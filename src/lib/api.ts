import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Digest,
  HistoryIndexEntry,
  LatestPayload,
  NewsItem,
  Overview,
  PublicationDay,
  Repo,
  ReportsPayload,
  Trends,
} from '../types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code = 'DATA_ERROR',
    readonly status = 0,
  ) {
    super(message);
  }
}

const BASE = import.meta.env.BASE_URL || '/';

export function staticUrl(rel: string): string {
  return `${BASE}${rel.replace(/^\/+/, '')}`;
}

const shardCache = new Map<string, Promise<unknown>>();

function fetchShard<T>(relPath: string, force = false): Promise<T> {
  if (!force && shardCache.has(relPath)) {
    return shardCache.get(relPath) as Promise<T>;
  }
  const promise = fetch(staticUrl(relPath), {
    cache: 'no-cache',
    headers: { accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) throw new ApiError(`数据加载失败（HTTP ${res.status}）`, 'HTTP_ERROR', res.status);
      return (await res.json()) as T;
    })
    .catch((err) => {
      shardCache.delete(relPath);
      throw err instanceof ApiError ? err : new ApiError('网络请求失败，请检查连接后重试', 'NETWORK_ERROR');
    });
  shardCache.set(relPath, promise);
  return promise;
}

export function clearDataCache(): void {
  shardCache.clear();
}

const CATEGORY_LABELS: Record<string, string> = {
  llm: '大模型',
  agent: 'AI Agent',
  coding: 'AI 编程',
  mcp: 'MCP / Skills',
  oss: '开源项目',
  multimodal: '多模态',
  app: 'AI 应用',
  chip: '芯片与算力',
  research: '学术研究',
  business: 'AI 商业',
  policy: '行业政策',
};

function hoursSince(iso: string, now = Date.now()): number {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 9999;
  return Math.max(0, (now - t) / 3_600_000);
}

/** 计算下一次北京时间 07:45 或 16:45 的自动采集时间（ISO） */
function nextBeijingRun(now: Date): string {
  const OFFSET_MS = 8 * 3_600_000;
  const local = new Date(now.getTime() + OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  const candidates = [
    Date.UTC(y, m, d, 7, 45, 0) - OFFSET_MS,
    Date.UTC(y, m, d, 16, 45, 0) - OFFSET_MS,
    Date.UTC(y, m, d + 1, 7, 45, 0) - OFFSET_MS,
  ];
  const next = candidates.find((ts) => ts > now.getTime()) ?? candidates[2];
  return new Date(next).toISOString();
}

function repoMomentumScore(repo: Repo, now = Date.now()): number {
  const dayGain = repo.growthDay != null && repo.growthDay > 0 ? Math.min(160, Math.log10(1 + repo.growthDay) * 36) : 0;
  const weekGain = repo.growthWeek != null && repo.growthWeek > 0 ? Math.min(100, Math.log10(1 + repo.growthWeek) * 22) : 0;

  const createdMs = Date.parse(repo.createdAt);
  const ageDays = Number.isNaN(createdMs) ? 365 : Math.max(1, (now - createdMs) / 86_400_000);
  let velocityBonus = 0;
  if (ageDays <= 90) {
    const starsPerDay = repo.stars / ageDays;
    velocityBonus = Math.min(48, Math.log10(1 + starsPerDay) * 20);
    if (ageDays <= 14) velocityBonus += 14;
    else if (ageDays <= 30) velocityBonus += 8;
  }

  const pushedMs = Date.parse(repo.pushedAt);
  const pushedDays = Number.isNaN(pushedMs) ? 90 : Math.max(0, (now - pushedMs) / 86_400_000);
  const freshness =
    pushedDays <= 2 ? 16 : pushedDays <= 7 ? 11 : pushedDays <= 14 ? 6 : pushedDays <= 30 ? 2 : -8;

  const starBaseline = Math.log10(1 + Math.max(0, repo.stars)) * 3.5;
  return dayGain + weekGain + velocityBonus + freshness + starBaseline;
}

function rankRepos(repos: Repo[], window: string): { items: Repo[]; growthAvailable: boolean } {
  const list = repos.slice();
  const now = Date.now();
  const growthAvailable = list.some((r) => (r.growthDay ?? 0) > 0 || (r.growthWeek ?? 0) > 0);

  switch (window) {
    case 'popular':
      return {
        items: list.sort((a, b) => b.stars - a.stars).slice(0, 48),
        growthAvailable,
      };
    case 'active':
      return {
        items: list.sort((a, b) => Date.parse(b.pushedAt) - Date.parse(a.pushedAt)).slice(0, 48),
        growthAvailable,
      };
    case 'emerging': {
      const byVelocity = (a: Repo, b: Repo) => {
        const ageA = Math.max(1, (now - Date.parse(a.createdAt)) / 864e5);
        const ageB = Math.max(1, (now - Date.parse(b.createdAt)) / 864e5);
        return (b.stars / ageB + (b.growthDay ?? 0) * 2) - (a.stars / ageA + (a.growthDay ?? 0) * 2);
      };
      for (const days of [90, 180, 365]) {
        const cutoff = now - days * 864e5;
        const emerging = list.filter((r) => Date.parse(r.createdAt) > cutoff);
        if (emerging.length >= 6) {
          return { items: emerging.sort(byVelocity).slice(0, 48), growthAvailable };
        }
      }
      return { items: list.sort(byVelocity).slice(0, 48), growthAvailable };
    }
    case 'trending':
    default:
      return {
        items: list.sort((a, b) => repoMomentumScore(b, now) - repoMomentumScore(a, now)).slice(0, 48),
        growthAvailable,
      };
  }
}

function buildTrendsFromData(
  latest: LatestPayload,
  historyIndex: Record<string, HistoryIndexEntry> | null,
  days: number,
): Trends {
  const now = Date.now();
  const pool = latest.news.filter((n) => hoursSince(n.publishedAt, now) <= days * 24);

  const dayBuckets: { date: string; count: number; importance: number }[] = [];
  const catCount: Record<string, number> = {};
  const tagCount: Record<string, number> = {};
  const sourceCount: Record<string, number> = {};
  const vendorCount: Record<string, number> = {};

  if (historyIndex && Object.keys(historyIndex).length > 0) {
    const anchor = latest.historyDays[0] || new Date(now).toISOString().slice(0, 10);
    const anchorMs = Date.parse(`${anchor}T00:00:00Z`);
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(anchorMs - i * 864e5).toISOString().slice(0, 10);
      const entry = historyIndex[d];
      dayBuckets.push({
        date: d,
        count: entry?.count ?? 0,
        importance: entry?.avgImportance ?? 0,
      });
      if (entry) {
        for (const [k, v] of Object.entries(entry.categories ?? {})) catCount[k] = (catCount[k] ?? 0) + v;
        for (const [k, v] of Object.entries(entry.tags ?? {})) tagCount[k] = (tagCount[k] ?? 0) + v;
        for (const [k, v] of Object.entries(entry.sources ?? {})) sourceCount[k] = (sourceCount[k] ?? 0) + v;
        for (const [k, v] of Object.entries(entry.vendors ?? {})) vendorCount[k] = (vendorCount[k] ?? 0) + v;
      }
    }
  } else {
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(now - i * 864e5).toISOString().slice(0, 10);
      const items = pool.filter((n) => n.publishedAt.slice(0, 10) === d);
      dayBuckets.push({
        date: d,
        count: items.length,
        importance: items.length ? Math.round(items.reduce((s, n) => s + n.importance, 0) / items.length) : 0,
      });
    }
    for (const n of pool) {
      catCount[n.category] = (catCount[n.category] ?? 0) + 1;
      sourceCount[n.source] = (sourceCount[n.source] ?? 0) + 1;
      for (const t of n.tags) tagCount[t] = (tagCount[t] ?? 0) + 1;
    }
  }

  const byCategory = Object.entries(catCount)
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({ key, label: CATEGORY_LABELS[key] ?? key, count }));

  const tags = Object.entries(tagCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([tag, count]) => ({ tag, count }));

  const sources = Object.entries(sourceCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([source, count]) => ({ source, count }));

  const half = (days * 24) / 2;
  const recent = pool.filter((n) => hoursSince(n.publishedAt, now) <= half);
  const earlier = pool.filter((n) => hoursSince(n.publishedAt, now) > half);
  const shiftCats = new Set([...recent.map((n) => n.category), ...earlier.map((n) => n.category)]);
  const shift = [...shiftCats]
    .map((cat) => {
      const a = recent.filter((n) => n.category === cat).length;
      const b = earlier.filter((n) => n.category === cat).length;
      return { key: cat, label: CATEGORY_LABELS[cat] ?? cat, recent: a, earlier: b, delta: a - b };
    })
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
    .slice(0, 6);

  const emerging = tags
    .filter((t) => {
      const recentCount = pool.filter((n) => hoursSince(n.publishedAt, now) <= 72 && n.tags.includes(t.tag)).length;
      const older = pool.filter((n) => hoursSince(n.publishedAt, now) > 72 && n.tags.includes(t.tag)).length;
      return recentCount >= 2 && older <= Math.max(1, recentCount / 2);
    })
    .slice(0, 5);

  const withGrowth = latest.repos.filter((r) => (r.growthWeek ?? 0) > 0 || (r.growthDay ?? 0) > 0);
  const repos = (withGrowth.length
    ? withGrowth
        .slice()
        .sort((a, b) => (b.growthWeek ?? b.growthDay ?? 0) - (a.growthWeek ?? a.growthDay ?? 0))
        .slice(0, 8)
        .map((r) => ({ name: r.fullName, growth: r.growthWeek ?? r.growthDay ?? 0, stars: r.stars }))
    : latest.repos
        .slice()
        .sort((a, b) => repoMomentumScore(b, now) - repoMomentumScore(a, now))
        .slice(0, 8)
        .map((r) => ({ name: r.fullName, growth: r.stars, stars: r.stars })));

  const vendors = Object.entries(vendorCount)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([vendor, count]) => ({ vendor, count }));

  const totalItems = dayBuckets.reduce((s, d) => s + d.count, 0) || pool.length;

  return {
    days,
    byDay: dayBuckets,
    byCategory,
    tags,
    sources,
    shift,
    emerging,
    repos,
    vendors,
    coverage: {
      items: totalItems,
      sources: Object.keys(sourceCount).length || new Set(pool.map((n) => n.source)).size,
      from: dayBuckets[0]?.date ?? null,
      to: latest.updatedAt,
    },
    growthAvailable: latest.repos.some((r) => r.growthWeek != null),
  };
}

/**
 * 静态分片优先的数据适配器：
 * 保持与原 `/api/*` 一致的查询接口，底层按需加载 `public/data/*.json` 并在客户端内存完成极速筛选。
 */
export async function fetchApi<T>(path: string, _signal?: AbortSignal): Promise<T> {
  const url = new URL(path, 'https://ai-radar.local');
  const pathname = url.pathname;

  if (pathname === '/api/latest') {
    return (await fetchShard<LatestPayload>('data/latest.json')) as T;
  }

  const latest = await fetchShard<LatestPayload>('data/latest.json');

  if (pathname === '/api/overview') {
    const historyIndex = await fetchShard<Record<string, HistoryIndexEntry>>('data/history-index.json').catch(
      () => null,
    );
    const byId = new Map(latest.news.map((n) => [n.id, n]));
    const picks = latest.digest.itemIds.map((id) => byId.get(id)).filter((x): x is NewsItem => Boolean(x));
    const headline = (latest.digest.headlineId ? byId.get(latest.digest.headlineId) : null) ?? picks[0] ?? null;
    const repos = rankRepos(latest.repos, 'trending');
    const models = latest.models
      .slice()
      .sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))
      .slice(0, 6);
    const recentNews = latest.news
      .slice()
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 6);

    const overview: Overview = {
      date: latest.digest.date,
      headline,
      picks,
      digest: latest.digest,
      recentNews,
      repos: repos.items.slice(0, 4),
      repoGrowthAvailable: repos.growthAvailable,
      models,
      trends: buildTrendsFromData(latest, historyIndex, 7),
      report: latest.weeklyReport,
      stats: {
        total: latest.news.length,
        last24h: latest.news.filter((n) => hoursSince(n.publishedAt) < 24).length,
        sourcesTotal: latest.sources.length,
        sourcesOk: latest.sources.filter((s) => s.status === 'ok').length,
        repos: latest.repos.length,
        models: latest.models.length,
        tools: latest.tools.length,
        aiEnabled: latest.aiEnabled,
        analysisMode: latest.aiEnabled ? 'ai' : 'aggregate',
      },
      sourceHealth: latest.sources,
      updatedAt: latest.updatedAt,
      lastRunAt: latest.lastRunAt,
      lastRunStatus: latest.lastRunStatus,
      seedGeneratedAt: null,
      schedule: {
        mode: 'daily',
        hour: 8,
        timezone: 'Asia/Shanghai',
        nextRunAt: nextBeijingRun(new Date()),
        lastRunAt: latest.lastRunAt,
        status: 'idle',
        reason: 'github-actions',
      },
    };
    return overview as T;
  }

  if (pathname === '/api/news') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const category = url.searchParams.get('category') ?? '';
    const days = Number(url.searchParams.get('days') ?? '0');
    const sort = url.searchParams.get('sort') ?? 'latest';
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') ?? '200')));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? '0'));

    let list = latest.news.slice();
    if (category) list = list.filter((n) => n.category === category);
    if (days > 0) list = list.filter((n) => hoursSince(n.publishedAt) <= days * 24);
    if (q) {
      list = list.filter((n) =>
        `${n.title} ${n.titleZh ?? ''} ${n.summary} ${n.summaryEn ?? ''} ${n.tags.join(' ')} ${n.source}`
          .toLowerCase()
          .includes(q),
      );
    }

    const sorters: Record<string, (a: NewsItem, b: NewsItem) => number> = {
      importance: (a, b) => b.importance - a.importance,
      heat: (a, b) => b.heat - a.heat,
      latest: (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    };
    list.sort(sorters[sort] ?? sorters.latest);

    const total = list.length;
    const items = list.slice(offset, offset + limit);
    return { items, total, offset, limit, hasMore: offset + items.length < total } as T;
  }

  const newsMatch = pathname.match(/^\/api\/news\/([\w-]+)$/);
  if (newsMatch) {
    const item = latest.news.find((n) => n.id === newsMatch[1]);
    if (!item) throw new ApiError('该情报不存在或已归档', 'NEWS_NOT_FOUND', 404);
    const related = latest.news
      .filter((n) => n.id !== item.id && (n.category === item.category || n.tags.some((t) => item.tags.includes(t))))
      .sort((a, b) => b.importance - a.importance)
      .slice(0, 4);
    return { item, related } as T;
  }

  if (pathname === '/api/repos') {
    const win = url.searchParams.get('window') ?? 'trending';
    const language = url.searchParams.get('language') ?? '';
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    let { items, growthAvailable } = rankRepos(latest.repos, win);
    if (language) items = items.filter((r) => r.language === language);
    if (q) items = items.filter((r) => `${r.fullName} ${r.description} ${r.topics.join(' ')}`.toLowerCase().includes(q));
    return {
      window: win,
      growthAvailable,
      items,
      languages: [...new Set(latest.repos.map((r) => r.language).filter(Boolean))].slice(0, 12),
    } as T;
  }

  if (pathname === '/api/models') {
    const items = latest.models
      .slice()
      .sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
    return {
      items,
      vendors: [...new Set(items.map((m) => m.vendor))],
      types: [...new Set(items.map((m) => m.type))],
      disclaimer:
        '模型参数与价格优先采用人工核验数据，缺失项与近期旗舰模型由 OpenRouter API 自动同步补充；未知字段统一显示为“未知”。',
    } as T;
  }

  if (pathname === '/api/tools') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const category = url.searchParams.get('category') ?? '';
    const deployment = url.searchParams.get('deployment') ?? '';
    const open = url.searchParams.get('openSource') ?? '';
    let items = latest.tools.slice();
    if (q) items = items.filter((t) => `${t.name} ${t.description} ${t.tags.join(' ')}`.toLowerCase().includes(q));
    if (category) items = items.filter((t) => t.category === category);
    if (deployment) items = items.filter((t) => t.deployment === deployment);
    if (open === 'true') items = items.filter((t) => t.openSource === true);
    if (open === 'false') items = items.filter((t) => t.openSource === false);
    return {
      items,
      categories: [...new Set(latest.tools.map((t) => t.category))],
    } as T;
  }

  if (pathname === '/api/trends') {
    const days = Number(url.searchParams.get('days') ?? '7') === 30 ? 30 : 7;
    const historyIndex = await fetchShard<Record<string, HistoryIndexEntry>>('data/history-index.json').catch(
      () => null,
    );
    return buildTrendsFromData(latest, historyIndex, days) as T;
  }

  if (pathname === '/api/archive') {
    const [historyIndex, reports] = await Promise.all([
      fetchShard<Record<string, HistoryIndexEntry>>('data/history-index.json').catch(() => ({} as Record<string, HistoryIndexEntry>)),
      fetchShard<ReportsPayload>('data/reports.json').catch(() => ({ digests: {}, weekly: {} } as ReportsPayload)),
    ]);
    const dates = Object.values(historyIndex)
      .filter((d) => d.count > 0)
      .sort((a, b) => b.day.localeCompare(a.day))
      .map((d) => ({ date: d.day, count: d.count, top: null }));
    return {
      dates,
      digests: Object.keys(reports.digests).sort().reverse(),
      weeks: Object.keys(reports.weekly).sort().reverse(),
    } as T;
  }

  if (pathname === '/api/digest') {
    const date = url.searchParams.get('date') ?? latest.digest.date;
    const [pub, reports] = await Promise.all([
      fetchShard<PublicationDay>(`data/publications/${date}.json`).catch(() => null),
      fetchShard<ReportsPayload>('data/reports.json').catch(() => ({ digests: {}, weekly: {} } as ReportsPayload)),
    ]);
    const items = pub?.news ?? latest.news.filter((n) => n.publishedAt.slice(0, 10) === date);
    const digest: Digest = reports.digests[date] ??
      pub?.digest ?? {
        date,
        itemIds: items.slice(0, 10).map((i) => i.id),
        headlineId: items[0]?.id ?? null,
        insight: `当日共收录 ${items.length} 条情报。`,
        coverage: {
          itemCount: items.length,
          sourceCount: new Set(items.map((i) => i.source)).size,
          categories: {},
          rangeHours: 24,
        },
        generatedAt: latest.updatedAt,
        mode: 'heuristic',
      };
    return { digest, items: items.slice(0, 30) } as T;
  }

  if (pathname === '/api/report') {
    const week = url.searchParams.get('week') ?? latest.weeklyReport.weekKey;
    const reports = await fetchShard<ReportsPayload>('data/reports.json').catch(() => ({
      digests: {},
      weekly: {},
    } as ReportsPayload));
    return {
      report: reports.weekly[week] ?? latest.weeklyReport,
      weeks: Object.keys(reports.weekly).sort().reverse(),
    } as T;
  }

  if (pathname === '/api/sources') {
    return {
      sources: latest.sources,
      runs: latest.runs ?? [],
      analysisMode: latest.analysisMode,
      aiEnabled: latest.aiEnabled,
      aiModel: latest.aiModel,
      updatedAt: latest.updatedAt,
    } as T;
  }

  throw new ApiError(`未知接口 ${pathname}`, 'NOT_FOUND', 404);
}

interface ApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
}

export function useApi<T>(path: string | null, options: { pollMs?: number } = {}): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [tick, setTick] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchApi<T>(path, controller.signal)
      .then((result) => {
        if (!mounted.current || controller.signal.aborted) return;
        setData(result);
        setError(null);
      })
      .catch((err: ApiError) => {
        if (!mounted.current || controller.signal.aborted) return;
        setError(err instanceof ApiError ? err : new ApiError(String(err)));
      })
      .finally(() => {
        if (!mounted.current || controller.signal.aborted) return;
        setLoading(false);
      });

    return () => controller.abort();
  }, [path, tick]);

  useEffect(() => {
    if (!options.pollMs || !path) return;
    const id = setInterval(() => {
      clearDataCache();
      setTick((t) => t + 1);
    }, options.pollMs);
    return () => clearInterval(id);
  }, [options.pollMs, path]);

  const reload = useCallback(() => {
    clearDataCache();
    setTick((t) => t + 1);
  }, []);

  return { data, error, loading, reload };
}
