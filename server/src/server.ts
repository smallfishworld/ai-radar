import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectors } from './collectors';
import { config } from './config';
import { isAnalysisAvailable } from './ai/analyzer';
import { buildDigest, buildWeeklyReport, selectDailyItems } from './pipeline/digest';
import { CATEGORY_ZH } from './pipeline/classify';
import { repoMomentumScore } from './pipeline/news';
import { isRunning, schedulerState } from './pipeline/run';
import { triggerManualRun, schedulerInfo } from './scheduler';
import { store } from './store';
import type { Category, NewsItem, StoreState, ToolCategory, Repo } from './types';
import { dateKey, hoursSince, isoNow, weekKey } from './utils/text';

const here = path.dirname(fileURLToPath(import.meta.url));
const startedAt = Date.now();
let htmlCache: string | null = null;
let lastManualRun = 0;

/** 只展示当前注册表中的数据源，避免已下线的来源残留在健康列表里。 */
const activeSourceIds = new Set(collectors.map((c) => c.id));

function activeSources(state: StoreState) {
  return Object.values(state.sources).filter((s) => activeSourceIds.has(s.id));
}

function sendJSON(res: http.ServerResponse, status: number, payload: unknown, cache = 'public, max-age=30, stale-while-revalidate=120'): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': cache,
    'content-length': Buffer.byteLength(body),
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

function ok(res: http.ServerResponse, data: unknown, cache?: string): void {
  sendJSON(res, 200, { ok: true, data, generatedAt: isoNow() }, cache);
}

function fail(res: http.ServerResponse, status: number, code: string, message: string): void {
  sendJSON(res, status, { ok: false, error: { code, message } }, 'no-store');
}

async function readHtml(): Promise<string | null> {
  if (htmlCache) return htmlCache;
  const candidates = [
    path.join(here, 'html', 'index.html'),
    path.join(process.cwd(), 'build', 'html', 'index.html'),
    path.join(process.cwd(), 'index.html'),
  ];
  for (const file of candidates) {
    try {
      htmlCache = await fs.readFile(file, 'utf8');
      return htmlCache;
    } catch {
      // 继续尝试下一个位置
    }
  }
  return null;
}

function pickItem(state: StoreState, id: string | null | undefined): NewsItem | null {
  if (!id) return null;
  return state.news.find((n) => n.id === id) ?? null;
}

function rankings(state: StoreState, date: string) {
  const pool = selectDailyItems(state, date);
  return pool
    .slice()
    .sort((a, b) => b.importance * 0.62 + b.heat * 0.38 - (a.importance * 0.62 + a.heat * 0.38))
    .slice(0, 10);
}

function repoRanking(state: StoreState, window: string): { items: Repo[]; growthAvailable: boolean } {
  const repos = state.repos.slice();
  const now = Date.now();
  const growthAvailable = repos.some((r) => (r.growthDay ?? 0) > 0 || (r.growthWeek ?? 0) > 0);

  switch (window) {
    case 'popular':
      return { items: repos.sort((a, b) => b.stars - a.stars).slice(0, 48), growthAvailable };
    case 'active':
      return { items: repos.sort((a, b) => Date.parse(b.pushedAt) - Date.parse(a.pushedAt)).slice(0, 48), growthAvailable };
    case 'emerging': {
      const byVelocity = (a: Repo, b: Repo) => {
        const ageA = Math.max(1, (now - Date.parse(a.createdAt)) / 864e5);
        const ageB = Math.max(1, (now - Date.parse(b.createdAt)) / 864e5);
        return (b.stars / ageB + (b.growthDay ?? 0) * 2) - (a.stars / ageA + (a.growthDay ?? 0) * 2);
      };
      for (const days of [90, 180, 365]) {
        const cutoff = now - days * 864e5;
        const pool = repos.filter((r) => Date.parse(r.createdAt) > cutoff);
        if (pool.length >= 6) return { items: pool.sort(byVelocity).slice(0, 48), growthAvailable };
      }
      return { items: repos.sort(byVelocity).slice(0, 48), growthAvailable };
    }
    case 'today': {
      const withGrowth = repos.filter((r) => (r.growthDay ?? 0) > 0).sort((a, b) => (b.growthDay ?? 0) - (a.growthDay ?? 0));
      return { items: (withGrowth.length ? withGrowth : repos.sort((a, b) => repoMomentumScore(b, now) - repoMomentumScore(a, now))).slice(0, 48), growthAvailable };
    }
    case 'growing': {
      const items = repos.filter((r) => (r.growthWeek ?? 0) > 0).sort((a, b) => (b.growthWeek ?? 0) - (a.growthWeek ?? 0));
      return { items: (items.length ? items : repos.sort((a, b) => repoMomentumScore(b, now) - repoMomentumScore(a, now))).slice(0, 48), growthAvailable };
    }
    case 'trending':
    default:
      return {
        items: repos.sort((a, b) => repoMomentumScore(b, now) - repoMomentumScore(a, now)).slice(0, 48),
        growthAvailable,
      };
  }
}

function computeTrends(days: number) {
  const state = store.get();
  const now = Date.now();
  const pool = state.news.filter((n) => hoursSince(n.publishedAt, now) <= days * 24);

  const dayBuckets: { date: string; count: number; importance: number }[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now - i * 864e5).toISOString().slice(0, 10);
    const items = pool.filter((n) => n.publishedAt.slice(0, 10) === d);
    dayBuckets.push({
      date: d,
      count: items.length,
      importance: items.length ? Math.round(items.reduce((s, n) => s + n.importance, 0) / items.length) : 0,
    });
  }

  const byCategory: { key: string; label: string; count: number }[] = [];
  const catCount: Record<string, number> = {};
  for (const n of pool) catCount[n.category] = (catCount[n.category] ?? 0) + 1;
  for (const [key, count] of Object.entries(catCount).sort((a, b) => b[1] - a[1])) {
    byCategory.push({ key, label: CATEGORY_ZH[key as Category] ?? key, count });
  }

  const tagCount: Record<string, number> = {};
  for (const n of pool) for (const t of n.tags) tagCount[t] = (tagCount[t] ?? 0) + 1;
  const tags = Object.entries(tagCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([tag, count]) => ({ tag, count }));

  const sourceCount: Record<string, number> = {};
  for (const n of pool) sourceCount[n.source] = (sourceCount[n.source] ?? 0) + 1;
  const sources = Object.entries(sourceCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([source, count]) => ({ source, count }));

  // 关注度变化：前后两段窗口对比
  const half = days * 24 / 2;
  const recent = pool.filter((n) => hoursSince(n.publishedAt, now) <= half);
  const earlier = pool.filter((n) => hoursSince(n.publishedAt, now) > half);
  const shiftCats = new Set([...recent.map((n) => n.category), ...earlier.map((n) => n.category)]);
  const shift = [...shiftCats]
    .map((cat) => {
      const a = recent.filter((n) => n.category === cat).length;
      const b = earlier.filter((n) => n.category === cat).length;
      return { key: cat, label: CATEGORY_ZH[cat] ?? cat, recent: a, earlier: b, delta: a - b };
    })
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
    .slice(0, 6);

  // 新兴技术：近 3 天出现频次高但更早出现极少
  const emerging = tags
    .filter((t) => {
      const recentCount = pool.filter((n) => hoursSince(n.publishedAt, now) <= 72 && n.tags.includes(t.tag)).length;
      const older = pool.filter((n) => hoursSince(n.publishedAt, now) > 72 && n.tags.includes(t.tag)).length;
      return recentCount >= 2 && older <= Math.max(1, recentCount / 2);
    })
    .slice(0, 5);

  const repos = state.repos
    .filter((r) => r.growthWeek != null)
    .sort((a, b) => (b.growthWeek ?? 0) - (a.growthWeek ?? 0))
    .slice(0, 8)
    .map((r) => ({ name: r.fullName, growth: r.growthWeek ?? 0, stars: r.stars }));

  const vendors = ['OpenAI', 'Anthropic', 'Google', 'DeepSeek', 'Qwen', 'Meta', 'Mistral', 'xAI', 'Moonshot', '智谱', 'MiniMax']
    .map((vendor) => ({ vendor, count: tagCount[vendor] ?? 0 }))
    .filter((v) => v.count > 0)
    .sort((a, b) => b.count - a.count);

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
      items: pool.length,
      sources: new Set(pool.map((n) => n.source)).size,
      from: pool.length ? pool.reduce((min, n) => (n.publishedAt < min ? n.publishedAt : min), pool[0].publishedAt) : null,
      to: isoNow(),
    },
    growthAvailable: state.repos.some((r) => r.growthWeek != null),
  };
}

function handleAPI(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
  const state = store.get();
  const pathname = url.pathname;

  if (pathname === '/api/health') {
    const sources = activeSources(state);
    ok(res, {
      status: 'ok',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      aiEnabled: isAnalysisAvailable(),
      scheduler: schedulerState(),
      sources: {
        total: sources.length,
        ok: sources.filter((s) => s.status === 'ok').length,
        error: sources.filter((s) => s.status === 'error').length,
      },
      news: state.news.length,
      updatedAt: state.meta.updatedAt,
    }, 'no-store');
    return true;
  }

  if (pathname === '/api/config') {
    ok(res, {
      aiEnabled: isAnalysisAvailable(),
      aiModel: isAnalysisAvailable() ? config.ai.model : null,
      schedule: schedulerInfo(),
      categories: Object.entries(CATEGORY_ZH).map(([id, label]) => ({ id, label })),
      sources: collectors.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
      seedGeneratedAt: state.meta.seedGeneratedAt,
      updatedAt: state.meta.updatedAt,
      lastRunAt: state.meta.lastRunAt,
      lastRunStatus: state.meta.lastRunStatus,
      version: '0.1.0',
    });
    return true;
  }

  if (pathname === '/api/overview') {
    const today = dateKey();
    const digest = state.digests[today] ?? buildDigest(state, today);
    const ranked = rankings(state, today);
    const repos = repoRanking(state, 'trending');
    const models = state.models
      .slice()
      .sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))
      .slice(0, 6);
    const recentNews = state.news
      .slice()
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 6);
    const sources = activeSources(state);
    const trends = computeTrends(7);

    ok(res, {
      date: today,
      headline: pickItem(state, digest.headlineId),
      picks: digest.itemIds.map((id) => pickItem(state, id)).filter(Boolean),
      digest,
      recentNews,
      repos: repos.items.slice(0, 4),
      repoGrowthAvailable: repos.growthAvailable,
      models,
      trends,
      report: state.reports[weekKey()] ?? buildWeeklyReport(state),
      stats: {
        total: state.news.length,
        last24h: state.news.filter((n) => hoursSince(n.publishedAt) < 24).length,
        sourcesTotal: sources.length,
        sourcesOk: sources.filter((s) => s.status === 'ok').length,
        repos: state.repos.length,
        models: state.models.length,
        tools: state.tools.length,
        aiEnabled: isAnalysisAvailable(),
        analysisMode: isAnalysisAvailable() ? 'ai' : 'aggregate',
      },
      sourceHealth: sources.sort((a, b) => a.name.localeCompare(b.name)),
      updatedAt: state.meta.updatedAt,
      lastRunAt: state.meta.lastRunAt,
      lastRunStatus: state.meta.lastRunStatus,
      seedGeneratedAt: state.meta.seedGeneratedAt,
      schedule: schedulerInfo(),
    });
    return true;
  }

  if (pathname === '/api/news') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const category = url.searchParams.get('category') ?? '';
    const days = Number(url.searchParams.get('days') ?? '0');
    const date = url.searchParams.get('date') ?? '';
    const sort = url.searchParams.get('sort') ?? 'latest';
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? '30')));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? '0'));
    const source = url.searchParams.get('source') ?? '';

    let list = state.news.slice();
    if (category) list = list.filter((n) => n.category === category);
    if (source) list = list.filter((n) => n.source === source);
    if (days > 0) list = list.filter((n) => hoursSince(n.publishedAt) <= days * 24);
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) list = list.filter((n) => n.publishedAt.slice(0, 10) === date);
    if (q) {
      list = list.filter((n) =>
        `${n.title} ${n.titleZh ?? ''} ${n.summary} ${n.tags.join(' ')} ${n.source}`.toLowerCase().includes(q),
      );
    }
    const sorters: Record<string, (a: NewsItem, b: NewsItem) => number> = {
      importance: (a, b) => b.importance - a.importance,
      heat: (a, b) => b.heat - a.heat,
      latest: (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
      oldest: (a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt),
    };
    list.sort(sorters[sort] ?? sorters.latest);
    const total = list.length;
    const items = list.slice(offset, offset + limit);
    ok(res, { items, total, offset, limit, hasMore: offset + items.length < total });
    return true;
  }

  const newsMatch = pathname.match(/^\/api\/news\/([\w-]+)$/);
  if (newsMatch) {
    const item = state.news.find((n) => n.id === newsMatch[1]);
    if (!item) {
      fail(res, 404, 'NEWS_NOT_FOUND', '该情报不存在或已过期');
      return true;
    }
    const related = state.news
      .filter((n) => n.id !== item.id && (n.category === item.category || n.tags.some((t) => item.tags.includes(t))))
      .sort((a, b) => b.importance - a.importance)
      .slice(0, 4);
    ok(res, { item, related });
    return true;
  }

  if (pathname === '/api/digest') {
    const date = url.searchParams.get('date') ?? dateKey();
    const digest = state.digests[date] ?? buildDigest(state, date);
    ok(res, {
      digest,
      items: digest.itemIds.map((id) => pickItem(state, id)).filter(Boolean),
    });
    return true;
  }

  if (pathname === '/api/repos') {
    const window = url.searchParams.get('window') ?? 'week';
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const language = url.searchParams.get('language') ?? '';
    let { items, growthAvailable } = repoRanking(state, window);
    if (q) {
      items = items.filter((r) => `${r.fullName} ${r.description} ${r.topics.join(' ')}`.toLowerCase().includes(q));
    }
    if (language) items = items.filter((r) => r.language === language);
    ok(res, {
      window,
      growthAvailable,
      items,
      languages: [...new Set(state.repos.map((r) => r.language).filter(Boolean))].slice(0, 12),
    });
    return true;
  }

  if (pathname === '/api/models') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const vendor = url.searchParams.get('vendor') ?? '';
    const type = url.searchParams.get('type') ?? '';
    const open = url.searchParams.get('openSource') ?? '';
    let items = state.models.slice();
    if (q) items = items.filter((m) => `${m.name} ${m.vendor} ${m.capabilities.join(' ')}`.toLowerCase().includes(q));
    if (vendor) items = items.filter((m) => m.vendor === vendor);
    if (type) items = items.filter((m) => m.type === type);
    if (open === 'true') items = items.filter((m) => m.openSource === true);
    if (open === 'false') items = items.filter((m) => m.openSource === false);
    items.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
    ok(res, {
      items,
      vendors: [...new Set(state.models.map((m) => m.vendor))],
      types: [...new Set(state.models.map((m) => m.type))],
      disclaimer: '模型参数与价格仅在可核验时展示；未知字段统一显示为“未知”，不做推测。目录由 data/catalog.json 维护。',
    });
    return true;
  }

  if (pathname === '/api/tools') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const category = url.searchParams.get('category') ?? '';
    const deployment = url.searchParams.get('deployment') ?? '';
    const open = url.searchParams.get('openSource') ?? '';
    let items = state.tools.slice();
    if (q) items = items.filter((t) => `${t.name} ${t.description} ${t.tags.join(' ')}`.toLowerCase().includes(q));
    if (category) items = items.filter((t) => t.category === (category as ToolCategory));
    if (deployment) items = items.filter((t) => t.deployment === deployment);
    if (open === 'true') items = items.filter((t) => t.openSource === true);
    if (open === 'false') items = items.filter((t) => t.openSource === false);
    ok(res, {
      items,
      categories: [...new Set(state.tools.map((t) => t.category))],
    });
    return true;
  }

  if (pathname === '/api/trends') {
    const days = Number(url.searchParams.get('days') ?? '7');
    ok(res, computeTrends(days === 30 ? 30 : 7));
    return true;
  }

  if (pathname === '/api/report') {
    const key = url.searchParams.get('week') ?? weekKey();
    const report = state.reports[key] ?? buildWeeklyReport(state, key);
    ok(res, { report, weeks: Object.keys(state.reports).sort().reverse() });
    return true;
  }

  if (pathname === '/api/archive') {
    const buckets: Record<string, { date: string; count: number; top: { id: string; title: string; importance: number } | null }> = {};
    for (const item of state.news) {
      const d = item.publishedAt.slice(0, 10);
      if (!buckets[d]) buckets[d] = { date: d, count: 0, top: null };
      buckets[d].count += 1;
      if (!buckets[d].top || item.importance > buckets[d].top!.importance) {
        buckets[d].top = { id: item.id, title: item.title, importance: item.importance };
      }
    }
    const dates = Object.values(buckets).sort((a, b) => (a.date < b.date ? 1 : -1));
    ok(res, {
      dates,
      digests: Object.keys(state.digests).sort().reverse(),
      weeks: Object.keys(state.reports).sort().reverse(),
    });
    return true;
  }

  if (pathname === '/api/sources') {
    ok(res, {
      sources: activeSources(state).sort((a, b) => a.name.localeCompare(b.name)),
      runs: state.runs.slice(-8).reverse(),
    });
    return true;
  }

  if (pathname === '/api/export') {
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="ai-radar-${dateKey()}.json"`,
      'cache-control': 'no-store',
    });
    res.end(store.exportJSON());
    return true;
  }

  if (pathname === '/api/refresh') {
    if (req.method !== 'POST') {
      fail(res, 405, 'METHOD_NOT_ALLOWED', '请使用 POST 触发采集');
      return true;
    }
    if (isRunning()) {
      sendJSON(res, 202, { ok: true, data: { started: false, reason: 'already-running' } }, 'no-store');
      return true;
    }
    if (Date.now() - lastManualRun < 60_000) {
      sendJSON(res, 429, { ok: false, error: { code: 'RATE_LIMITED', message: '采集请求过于频繁，请稍后再试' } }, 'no-store');
      return true;
    }
    lastManualRun = Date.now();
    void triggerManualRun().catch((error) => console.warn('[manual] run failed:', (error as Error).message));
    sendJSON(res, 202, { ok: true, data: { started: true } }, 'no-store');
    return true;
  }

  return false;
}

const MIME: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

async function assetRoot(): Promise<string | null> {
  const candidates = [
    path.join(here, 'web'),
    path.join(process.cwd(), 'dist', 'web'),
    path.join(process.cwd(), 'build', 'web'),
  ];
  for (const dir of candidates) {
    try {
      await fs.access(path.join(dir, 'index.html'));
      return dir;
    } catch {
      // 继续尝试下一个位置
    }
  }
  return null;
}

/** 提供前端静态资源；所有路径都限制在资源根目录内，防止目录穿越。 */
async function serveStatic(pathname: string, res: http.ServerResponse): Promise<boolean> {
  const root = await assetRoot();
  if (!root) return false;
  const relative = pathname.replace(/^\/+/, '');
  if (!relative || relative.includes('..')) return false;
  const filePath = path.resolve(root, relative);
  if (!filePath.startsWith(path.resolve(root) + path.sep)) return false;

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      'content-length': data.byteLength,
      'x-content-type-options': 'nosniff',
    });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  if (url.pathname.startsWith('/api/')) {
    try {
      const handled = handleAPI(req, res, url);
      if (!handled) fail(res, 404, 'NOT_FOUND', `未找到接口 ${url.pathname}`);
    } catch (error) {
      console.error('[api] error:', error);
      fail(res, 500, 'INTERNAL_ERROR', '服务内部错误，请稍后重试');
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    fail(res, 405, 'METHOD_NOT_ALLOWED', '仅支持 GET');
    return;
  }

  // 静态资源（含内容哈希的 JS/CSS、favicon 等）
  if (path.extname(url.pathname) !== '' && url.pathname !== '/') {
    if (await serveStatic(url.pathname, res)) return;
  }

  const html = await readHtml();
  if (!html) {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end('前端构建产物缺失：请先执行 npm run build。');
    return;
  }
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : html);
}

export function createServer(): http.Server {
  return http.createServer((req, res) => {
    void handle(req, res);
  });
}
