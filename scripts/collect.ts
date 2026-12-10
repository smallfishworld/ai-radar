/**
 * 统一静态采集与分析管线 CLI（npm run collect）
 * 适配 GitHub Actions 零成本定时运行，输出按日分片 JSON、feed.xml、llms.txt 与 analysis-queue.json。
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import catalog from '../data/catalog.json';
import { collectors } from '../server/src/collectors';
import { syncModelCatalog } from '../server/src/collectors/catalog-sync';
import { config } from '../server/src/config';
import {
  analyzeNewsWithAI,
  analyzeReposWithAI,
  applyBilingualAnalysis,
  refineDigestWithAI,
  refineWeeklyWithAI,
} from '../server/src/ai/analyzer';
import {
  applyEditorialDrafts,
  buildAnalysisQueue,
  EditorialSubmissionSchema,
  mergeEditorialSubmission,
  type EditorialDrafts,
} from '../server/src/ai/editorial';
import {
  budgetUsed,
  isAiEnabled,
  resetBudget,
  validatedCalls,
} from '../server/src/ai/provider';
import { buildDigest, buildWeeklyReport } from '../server/src/pipeline/digest';
import { buildLlmsTxt, buildRssFeed } from '../server/src/pipeline/feeds-out';
import { ingestNews, ingestRepos } from '../server/src/pipeline/news';
import { dispatchNotifications } from '../server/src/pipeline/notify';
import { selectEditorialCandidates } from '../server/src/pipeline/selection';
import {
  readJsonFile,
  writeJsonAtomic,
  writeStaticShards,
} from '../server/src/pipeline/static-output';
import type {
  LatestPayload,
  ModelInfo,
  ReportsPayload,
  RunLog,
  SourceHealth,
  StoreState,
  ToolInfo,
} from '../server/src/types';
import { beijingDay, hashId, isoNow, normalizeUrl, weekKey } from '../server/src/utils/text';

const dataDir = path.resolve(process.cwd(), config.staticDataDir);
const publicDir = path.dirname(dataDir);
const editorialPath = path.join(dataDir, 'editorial-drafts.json');
const cachePath = path.join(dataDir, 'analysis-cache.json');

async function main() {
  resetBudget();
  const now = new Date();
  const today = beijingDay(now);
  const startedAt = now.toISOString();

  // 1. 加载上次静态快照、分析缓存与云端任务回填草稿
  const previous = await readJsonFile<Partial<LatestPayload>>(path.join(dataDir, 'latest.json'), {});
  const aiCache = await readJsonFile<Record<string, { at: string; value: unknown }>>(cachePath, {});
  const prevReports = await readJsonFile<ReportsPayload>(path.join(dataDir, 'reports.json'), {
    digests: {},
    weekly: {},
  });

  let drafts: EditorialDrafts = { articles: [], reports: [] };
  try {
    drafts = EditorialSubmissionSchema.parse(
      await readJsonFile<EditorialDrafts>(editorialPath, { articles: [], reports: [] }),
    );
  } catch {
    console.warn('[editorial] existing drafts failed schema validation, starting fresh');
  }

  // 处理来自 GitHub Actions workflow_dispatch 的外部云端任务分析提交
  const incomingEditorial = process.env.RADAR_EDITORIAL_JSON?.trim();
  if (incomingEditorial) {
    const parsedIncoming = EditorialSubmissionSchema.parse(JSON.parse(incomingEditorial));
    const currentQueue = buildAnalysisQueue(
      previous.news ?? [],
      prevReports.digests,
      prevReports.weekly,
      drafts,
      now,
      previous.repos ?? [],
    );
    drafts = mergeEditorialSubmission(drafts, parsedIncoming, currentQueue);
    await writeJsonAtomic(editorialPath, drafts);
    console.log(
      `[editorial] merged incoming submission: +${parsedIncoming.articles.length} articles, +${parsedIncoming.reports.length} reports`,
    );
  }

  // 2. 自动同步模型目录（OpenRouter -> 合并人工核验 catalog.json）
  const rawCatalog = catalog as unknown as { models: ModelInfo[]; tools: ToolInfo[] };
  let models = rawCatalog.models ?? [];
  if (config.catalogSync.enabled) {
    const synced = await syncModelCatalog(models);
    models = synced.models;
    console.log(`[catalog] models=${models.length} (synced=${synced.synced})`);
  }

  // 3. 并发采集所有数据源（单源失败隔离）
  const runLog: RunLog = {
    id: `${Date.now()}`,
    startedAt,
    finishedAt: null,
    status: 'running',
    sources: [],
    newItems: 0,
    aiCalls: 0,
  };

  const prevSourceMap = new Map((previous.sources ?? []).map((s) => [s.id, s]));
  const collectedNews: Parameters<typeof ingestNews>[1] = [];
  const collectedRepos: Parameters<typeof ingestRepos>[1] = [];
  const sourceHealth: SourceHealth[] = [];
  let failures = 0;

  // 控制 5 路并发抓取，兼顾速度与礼貌限流
  const queue = [...collectors];
  await Promise.all(
    Array.from({ length: Math.min(5, queue.length) }, async () => {
      for (let collector = queue.shift(); collector; collector = queue.shift()) {
        const prevHealth = prevSourceMap.get(collector.id);
        const start = Date.now();
        try {
          const result = await collector.run();
          const latencyMs = Date.now() - start;
          const items = result.items ?? [];
          const repos = result.repos ?? [];
          collectedNews.push(...items);
          collectedRepos.push(...repos);
          const count = items.length + repos.length;
          sourceHealth.push({
            id: collector.id,
            name: collector.name,
            kind: collector.kind,
            status: 'ok',
            lastRunAt: isoNow(),
            lastSuccessAt: isoNow(),
            lastError: null,
            itemsLastRun: count,
            totalItems: (prevHealth?.totalItems ?? 0) + count,
            latencyMs,
            consecutiveFailures: 0,
          });
          runLog.sources.push({ id: collector.id, ok: true, items: count, error: null, latencyMs });
          console.log(`[collect] ${collector.id}: +${items.length} news, +${repos.length} repos (${latencyMs}ms)`);
        } catch (error) {
          failures += 1;
          const latencyMs = Date.now() - start;
          const msg = (error as Error).message.slice(0, 300);
          sourceHealth.push({
            id: collector.id,
            name: collector.name,
            kind: collector.kind,
            status: prevHealth?.lastSuccessAt ? 'degraded' : 'error',
            lastRunAt: isoNow(),
            lastSuccessAt: prevHealth?.lastSuccessAt ?? null,
            lastError: msg,
            itemsLastRun: 0,
            totalItems: prevHealth?.totalItems ?? 0,
            latencyMs,
            consecutiveFailures: (prevHealth?.consecutiveFailures ?? 0) + 1,
          });
          runLog.sources.push({ id: collector.id, ok: false, items: 0, error: msg, latencyMs });
          console.warn(`[collect] ${collector.id} failed: ${msg}`);
        }
      }
    }),
  );

  // 4. 构建工作状态并执行去重、跨语言聚类与 4 维评分
  const state: StoreState = {
    schema: 2,
    meta: {
      createdAt: previous.updatedAt ?? startedAt,
      updatedAt: startedAt,
      lastRunAt: startedAt,
      lastRunStatus: 'running',
      seedGeneratedAt: null,
      aiEnabled: isAiEnabled(),
      aiModel: isAiEnabled() ? config.ai.model : null,
    },
    news: (previous.news ?? []).map((n) => ({ ...n })),
    repos: (previous.repos ?? []).map((r) => ({ ...r })),
    models,
    tools: rawCatalog.tools ?? [],
    digests: { ...prevReports.digests },
    reports: { ...prevReports.weekly },
    sources: Object.fromEntries(sourceHealth.map((s) => [s.id, s])),
    runs: previous.runs ? [...(previous.runs as RunLog[])] : [],
    aiCache,
  };

  const created = ingestNews(state, collectedNews, now.getTime());
  ingestRepos(state, collectedRepos);

  // 合入来自 ChatGPT 等云端任务主动采集的新线索（验证 HTTPS 链接真实可达，防止幻觉假链接）
  let discoveriesImported = 0;
  for (const disc of drafts.discoveries ?? []) {
    const normUrl = normalizeUrl(disc.url);
    const id = hashId(normUrl);
    let existing = state.news.find((n) => n.id === id);
    if (!existing) {
      let reachable = false;
      try {
        const res = await fetch(normUrl, {
          method: 'HEAD',
          redirect: 'follow',
          signal: AbortSignal.timeout(5000),
          headers: { 'user-agent': config.userAgent },
        });
        reachable = res.ok || res.status === 403 || res.status === 405;
      } catch {
        reachable = false;
      }
      if (!reachable) {
        console.warn(`[editorial] skipped unreachable discovery URL: ${normUrl}`);
        continue;
      }
      ingestNews(
        state,
        [
          {
            title: disc.title,
            url: normUrl,
            summary: disc.analysis.summary.zh,
            publishedAt: disc.publishedAt,
            source: disc.source,
            sourceType: 'curated',
            suggestedCategory: disc.analysis.category,
            tags: disc.analysis.tags,
          },
        ],
        now.getTime(),
      );
      existing = state.news.find((n) => n.id === id);
    }
    if (existing && existing.analysisOrigin !== 'model-api') {
      applyBilingualAnalysis(existing, disc.analysis, 'cloud-task');
      discoveriesImported += 1;
    }
  }

  if (state.news.length === 0) {
    throw new Error('No news data available after collection');
  }

  // 5. 先应用云端任务回填结果，再执行可选 API 并发分析
  const imported = applyEditorialDrafts(state.news, state.digests, state.reports, drafts, state.repos);

  let apiCalls = 0;
  if (config.ai.verify && !isAiEnabled()) {
    throw new Error('AI_VERIFY=true requires AI_API_KEY and AI_MODEL to be configured');
  }

  if (isAiEnabled()) {
    const candidates = selectEditorialCandidates(
      state.news,
      now,
      (item) => item.analysisMode !== 'ai',
      config.ai.requestLimit,
    ).map((c) => c.item);
    const fallbackPool = candidates.length
      ? candidates
      : state.news
          .filter((n) => n.analysisMode !== 'ai')
          .sort((a, b) => b.importance - a.importance)
          .slice(0, config.ai.requestLimit);

    apiCalls = await analyzeNewsWithAI(state, fallbackPool, config.ai.requestLimit);
    apiCalls += await analyzeReposWithAI(state, state.repos, 10);
  }

  // 6. 构建当日精选与周报（支持带角标的 AI 综述）
  const digest = buildDigest(state, today, now.getTime(), 'beijing');
  const existingDigest = state.digests[today];
  if (existingDigest?.mode === 'ai' && existingDigest.insight) {
    digest.insight = existingDigest.insight;
    digest.insightEn = existingDigest.insightEn;
    digest.mode = 'ai';
    digest.origin = existingDigest.origin;
  }
  const report = buildWeeklyReport(state, weekKey(now), now.getTime());
  const existingWeekly = state.reports[report.weekKey];
  if (existingWeekly?.mode === 'ai' && existingWeekly.summary) {
    report.summary = existingWeekly.summary;
    report.summaryEn = existingWeekly.summaryEn;
    report.mode = 'ai';
    report.origin = existingWeekly.origin;
  }

  state.digests[today] = digest;
  state.reports[report.weekKey] = report;
  applyEditorialDrafts([], state.digests, state.reports, drafts);

  if (isAiEnabled()) {
    await refineDigestWithAI(state, digest);
    await refineWeeklyWithAI(report);
  }

  if (config.ai.verify && validatedCalls() === 0) {
    throw new Error('AI_VERIFY failed: expected at least one newly validated AI API response');
  }

  // 7. 持久化静态分片、缓存、待分析队列、RSS 与 llms.txt
  runLog.finishedAt = isoNow();
  runLog.status = failures === 0 ? 'ok' : failures < collectors.length ? 'partial' : 'failed';
  runLog.newItems = created;
  runLog.aiCalls = apiCalls;
  state.runs.push(runLog);

  const hasAnyAi =
    isAiEnabled() ||
    imported.articles > 0 ||
    state.news.some((n) => n.analysisMode === 'ai');

  const { latest } = await writeStaticShards({
    dataDir,
    now,
    news: state.news,
    repos: state.repos,
    models: state.models,
    tools: state.tools,
    sources: sourceHealth.sort((a, b) => a.name.localeCompare(b.name)),
    digest,
    weeklyReport: report,
    analysisMode: config.ai.mode === 'api' && isAiEnabled() ? 'api' : hasAnyAi ? 'task' : 'aggregate',
    aiEnabled: hasAnyAi,
    aiModel: isAiEnabled() ? config.ai.model : null,
    lastRunStatus: runLog.status,
    runs: state.runs,
  });

  await writeJsonAtomic(cachePath, state.aiCache);

  const analysisQueue = buildAnalysisQueue(
    latest.news,
    state.digests,
    state.reports,
    drafts,
    now,
    latest.repos,
  );
  await writeJsonAtomic(path.join(dataDir, 'analysis-queue.json'), analysisQueue);

  const picks = digest.itemIds
    .map((id) => latest.news.find((n) => n.id === id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));

  const rssXml = buildRssFeed(latest.news, config.siteUrl, latest.updatedAt);
  await writeFile(path.join(publicDir, 'feed.xml'), rssXml, 'utf8');

  const llmsTxt = buildLlmsTxt({
    siteUrl: config.siteUrl,
    updatedAt: latest.updatedAt,
    digest,
    picks,
    repos: latest.repos,
    models: latest.models,
  });
  await writeFile(path.join(publicDir, 'llms.txt'), llmsTxt, 'utf8');

  // 8. 可选 Webhook 主动推送（Telegram / 飞书 / 钉钉 / Slack），自动按已推送 ID 去重
  const notifyRes = await dispatchNotifications(digest, picks, dataDir);

  console.log(
    JSON.stringify(
      {
        status: runLog.status,
        newItems: created,
        totalNews: latest.news.length,
        repos: latest.repos.length,
        models: latest.models.length,
        sourcesOk: sourceHealth.filter((s) => s.status === 'ok').length,
        sourcesTotal: sourceHealth.length,
        aiCalls: apiCalls,
        editorialImported: imported,
        tokenBudgetUsed: budgetUsed(),
        queueSize: analysisQueue.articles.length,
        notified: notifyRes.sent,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error('[collect] fatal:', error);
  process.exit(1);
});
