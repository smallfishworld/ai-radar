/**
 * 初始数据引导脚本：用真实公开接口抓取一次快照，写入 data/seed.json。
 * 仅用于生成可审计的初始数据，不生成任何虚构内容。
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { collectors } from '../server/src/collectors';
import { buildDigest, buildWeeklyReport } from '../server/src/pipeline/digest';
import { ingestNews, ingestRepos, recomputeGrowth } from '../server/src/pipeline/news';
import type { NewsItem, Repo, SourceHealth, StoreState } from '../server/src/types';
import { dateKey, isoNow, weekKey } from '../server/src/utils/text';

const state: StoreState = {
  schema: 1,
  meta: {
    createdAt: isoNow(),
    updatedAt: null,
    lastRunAt: null,
    lastRunStatus: 'idle',
    seedGeneratedAt: null,
    aiEnabled: false,
    aiModel: null,
  },
  news: [],
  repos: [],
  models: [],
  tools: [],
  digests: {},
  reports: {},
  sources: {},
  runs: [],
  aiCache: {},
};

// 在已有快照基础上增量累积，保留历史情报与仓库 Star 快照，便于计算真实增长
try {
  const previous = JSON.parse(await readFile(path.join(process.cwd(), 'data/seed.json'), 'utf8')) as {
    news?: NewsItem[];
    repos?: Repo[];
    sources?: Record<string, SourceHealth>;
  };
  state.news = previous.news ?? [];
  state.repos = previous.repos ?? [];
  state.sources = previous.sources ?? {};
  console.log(`[seed] loaded existing snapshot: ${state.news.length} news, ${state.repos.length} repos`);
} catch {
  console.log('[seed] no existing snapshot, starting fresh');
}

function health(id: string, name: string, kind: SourceHealth['kind']): SourceHealth {
  if (!state.sources[id]) {
    state.sources[id] = {
      id,
      name,
      kind,
      status: 'idle',
      lastRunAt: null,
      lastSuccessAt: null,
      lastError: null,
      itemsLastRun: 0,
      totalItems: 0,
      latencyMs: null,
      consecutiveFailures: 0,
    };
  }
  return state.sources[id];
}

let ok = 0;
let failed = 0;

for (const collector of collectors) {
  const started = Date.now();
  try {
    const result = await collector.run();
    const items = result.items ?? [];
    const repos = result.repos ?? [];
    const created = ingestNews(state, items);
    ingestRepos(state, repos);
    const h = health(collector.id, collector.name, collector.kind);
    h.status = 'ok';
    h.lastRunAt = isoNow();
    h.lastSuccessAt = isoNow();
    h.itemsLastRun = items.length + repos.length;
    h.totalItems = items.length + repos.length;
    h.latencyMs = Date.now() - started;
    ok += 1;
    console.log(`✓ ${collector.id}: ${items.length} news (${created} new), ${repos.length} repos, ${Date.now() - started}ms`);
  } catch (error) {
    const h = health(collector.id, collector.name, collector.kind);
    h.status = 'error';
    h.lastRunAt = isoNow();
    h.lastError = (error as Error).message.slice(0, 200);
    h.latencyMs = Date.now() - started;
    h.consecutiveFailures = 1;
    failed += 1;
    console.warn(`✗ ${collector.id}: ${(error as Error).message.slice(0, 160)}`);
  }
}

const today = dateKey();
// 按容差规则统一重算所有仓库的增长指标
recomputeGrowth(state.repos);
state.digests[today] = buildDigest(state, today);
const report = buildWeeklyReport(state, weekKey());
state.reports[report.weekKey] = report;
state.meta.seedGeneratedAt = isoNow();
state.meta.updatedAt = isoNow();
state.meta.lastRunAt = isoNow();
state.meta.lastRunStatus = failed === 0 ? 'ok' : ok > 0 ? 'partial' : 'failed';

const out = {
  generatedAt: state.meta.seedGeneratedAt,
  news: state.news,
  repos: state.repos,
  sources: Object.fromEntries(
    Object.entries(state.sources).filter(([id]) => collectors.some((c) => c.id === id)),
  ),
};

const file = path.join(process.cwd(), 'data/seed.json');
await writeFile(file, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
console.log(`\nseed written → ${file}`);
console.log(`news=${state.news.length} repos=${state.repos.length} sources ok=${ok} failed=${failed}`);
