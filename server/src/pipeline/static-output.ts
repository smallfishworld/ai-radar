import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  Digest,
  HistoryDaySnapshot,
  HistoryIndexEntry,
  LatestPayload,
  NewsItem,
  PublicationDay,
  Repo,
  ReportsPayload,
  SourceHealth,
  WeeklyReport,
} from '../types';

export function beijingDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function offsetDay(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

export async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(filePath, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw error;
  }
}

export async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data), 'utf8');
  await rename(tmp, filePath);
}

const VENDORS = [
  'OpenAI',
  'Anthropic',
  'Google',
  'DeepSeek',
  'Qwen',
  'Meta',
  'Mistral',
  'xAI',
  'Moonshot',
  '智谱',
  'MiniMax',
  'NVIDIA',
  'Microsoft',
];

function summarizeDay(day: string, items: NewsItem[]): HistoryIndexEntry {
  const categories: Record<string, number> = {};
  const tags: Record<string, number> = {};
  const vendors: Record<string, number> = {};
  const sources: Record<string, number> = {};
  let impSum = 0;

  for (const item of items) {
    impSum += item.importance;
    categories[item.category] = (categories[item.category] ?? 0) + 1;
    sources[item.source] = (sources[item.source] ?? 0) + 1;
    for (const tag of item.tags) {
      tags[tag] = (tags[tag] ?? 0) + 1;
    }
    const text = `${item.title} ${item.titleZh ?? ''} ${item.source} ${item.tags.join(' ')}`.toLowerCase();
    for (const vendor of VENDORS) {
      if (text.includes(vendor.toLowerCase())) {
        vendors[vendor] = (vendors[vendor] ?? 0) + 1;
      }
    }
  }

  return {
    day,
    count: items.length,
    avgImportance: items.length ? Math.round(impSum / items.length) : 0,
    categories,
    tags,
    vendors,
    sources,
  };
}

/**
 * 基于已持久化的按日快照（history/YYYY-MM-DD.json）计算仓库真实的 1 天 / 7 天 Star 增量。
 * 若恰好缺少 -1 天或 -7 天快照，自动回退到邻近日期快照，避免漏跑一次导致全量增长为空。
 */
export async function applySnapshotGrowth(
  dataDir: string,
  repos: Repo[],
  today: string,
): Promise<Repo[]> {
  const [snap1, snap2, snap7, snap6, snap8] = await Promise.all([
    readJsonFile<HistoryDaySnapshot | null>(path.join(dataDir, 'history', `${offsetDay(today, -1)}.json`), null),
    readJsonFile<HistoryDaySnapshot | null>(path.join(dataDir, 'history', `${offsetDay(today, -2)}.json`), null),
    readJsonFile<HistoryDaySnapshot | null>(path.join(dataDir, 'history', `${offsetDay(today, -7)}.json`), null),
    readJsonFile<HistoryDaySnapshot | null>(path.join(dataDir, 'history', `${offsetDay(today, -6)}.json`), null),
    readJsonFile<HistoryDaySnapshot | null>(path.join(dataDir, 'history', `${offsetDay(today, -8)}.json`), null),
  ]);

  const day1Map = new Map((snap1?.repos ?? []).map((r) => [r.fullName, r.stars]));
  const day2Map = new Map((snap2?.repos ?? []).map((r) => [r.fullName, r.stars]));
  const weekMaps = [snap7, snap6, snap8]
    .filter((s): s is HistoryDaySnapshot => Boolean(s))
    .map((s) => new Map(s.repos.map((r) => [r.fullName, r.stars])));

  return repos.map((repo) => {
    let growthDay = repo.growthDay;
    if (day1Map.has(repo.fullName)) {
      growthDay = repo.stars - day1Map.get(repo.fullName)!;
    } else if (day2Map.has(repo.fullName)) {
      growthDay = Math.round((repo.stars - day2Map.get(repo.fullName)!) / 2);
    }

    let growthWeek = repo.growthWeek;
    for (const wMap of weekMaps) {
      if (wMap.has(repo.fullName)) {
        growthWeek = repo.stars - wMap.get(repo.fullName)!;
        break;
      }
    }

    return {
      ...repo,
      growthDay,
      growthWeek,
    };
  });
}

/**
 * 写入按北京时间分片的静态数据目录：
 * - latest.json（首页与实时情报流，保留近 500 条）
 * - history-index.json（趋势分析按日聚合索引）
 * - history/YYYY-MM-DD.json（每日健康状态与 Repo Star 快照）
 * - publications/YYYY-MM-DD.json（按发布日期归档的完整情报）
 * - reports.json（历史每日精选与周报）
 */
export async function writeStaticShards(input: {
  dataDir: string;
  now: Date;
  news: NewsItem[];
  repos: Repo[];
  models: LatestPayload['models'];
  tools: LatestPayload['tools'];
  sources: SourceHealth[];
  digest: Digest;
  weeklyReport: WeeklyReport;
  analysisMode: 'api' | 'task' | 'aggregate';
  aiEnabled: boolean;
  aiModel: string | null;
  lastRunStatus: LatestPayload['lastRunStatus'];
  runs: LatestPayload['runs'];
}): Promise<{ latest: LatestPayload; publications: string[]; historyDays: string[] }> {
  const { dataDir, now, news, models, tools, sources, digest, weeklyReport } = input;
  const today = beijingDay(now);
  const asOf = now.toISOString();

  await mkdir(path.join(dataDir, 'history'), { recursive: true });
  await mkdir(path.join(dataDir, 'publications'), { recursive: true });

  const reposWithGrowth = await applySnapshotGrowth(dataDir, input.repos, today);

  // 1. 按发布日期分片写入 publications/YYYY-MM-DD.json 并更新 history-index.json
  const historyIndex = await readJsonFile<Record<string, HistoryIndexEntry>>(
    path.join(dataDir, 'history-index.json'),
    {},
  );
  const byPublishedDay = new Map<string, NewsItem[]>();
  for (const item of news) {
    const t = Date.parse(item.publishedAt);
    if (Number.isNaN(t)) continue;
    const pubDay = beijingDay(new Date(t));
    if (pubDay > today) continue;
    if (!byPublishedDay.has(pubDay)) byPublishedDay.set(pubDay, []);
    byPublishedDay.get(pubDay)!.push(item);
  }

  for (const [pubDay, dayItems] of byPublishedDay) {
    const pubPath = path.join(dataDir, 'publications', `${pubDay}.json`);
    const existing = await readJsonFile<PublicationDay>(pubPath, { day: pubDay, news: [] });
    const mergedMap = new Map<string, NewsItem>();
    for (const old of existing.news) mergedMap.set(old.id, old);
    for (const fresh of dayItems) mergedMap.set(fresh.id, fresh);
    const mergedNews = [...mergedMap.values()].sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    );
    await writeJsonAtomic(pubPath, {
      day: pubDay,
      news: mergedNews,
      digest: pubDay === digest.date ? digest : existing.digest ?? null,
    });
    historyIndex[pubDay] = {
      ...historyIndex[pubDay],
      ...summarizeDay(pubDay, mergedNews),
    };
  }

  // 更新今日采集健康覆盖度
  const online = sources.filter((s) => s.status === 'ok').length;
  historyIndex[today] = {
    day: today,
    count: historyIndex[today]?.count ?? 0,
    avgImportance: historyIndex[today]?.avgImportance ?? 0,
    categories: historyIndex[today]?.categories ?? {},
    tags: historyIndex[today]?.tags ?? {},
    vendors: historyIndex[today]?.vendors ?? {},
    sources: historyIndex[today]?.sources ?? {},
    asOf,
    online,
    total: sources.length,
  };

  // 2. 写入每日采集快照 history/YYYY-MM-DD.json
  const daySnap: HistoryDaySnapshot = {
    day: today,
    updatedAt: asOf,
    health: sources,
    repos: reposWithGrowth.map((r) => ({
      id: r.id,
      fullName: r.fullName,
      stars: r.stars,
      forks: r.forks,
    })),
    newsCount: byPublishedDay.get(today)?.length ?? 0,
  };
  await writeJsonAtomic(path.join(dataDir, 'history', `${today}.json`), daySnap);

  // 3. 更新 reports.json
  const reports = await readJsonFile<ReportsPayload>(path.join(dataDir, 'reports.json'), {
    digests: {},
    weekly: {},
  });
  reports.digests[digest.date] = digest;
  reports.weekly[weeklyReport.weekKey] = weeklyReport;
  await writeJsonAtomic(path.join(dataDir, 'reports.json'), reports);

  // 4. 统计已存在的历史与发布日期列表
  const historyFiles = (await readdir(path.join(dataDir, 'history')))
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map((f) => f.slice(0, 10))
    .sort()
    .reverse();

  const publications = Object.keys(historyIndex)
    .filter((k) => (historyIndex[k]?.count ?? 0) > 0)
    .sort()
    .reverse();

  // 5. 写入 history-index.json 与 latest.json（最新 500 条保持首屏轻快）
  await writeJsonAtomic(path.join(dataDir, 'history-index.json'), historyIndex);

  const latestNews = news
    .slice()
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 500);

  const latest: LatestPayload = {
    schema: 2,
    updatedAt: asOf,
    lastRunAt: asOf,
    lastRunStatus: input.lastRunStatus,
    analysisMode: input.analysisMode,
    aiEnabled: input.aiEnabled,
    aiModel: input.aiModel,
    news: latestNews,
    repos: reposWithGrowth,
    models,
    tools,
    sources,
    digest,
    weeklyReport,
    publications,
    historyDays: historyFiles,
    runs: input.runs.slice(-10),
  };

  await writeJsonAtomic(path.join(dataDir, 'latest.json'), latest);
  return { latest, publications, historyDays: historyFiles };
}
