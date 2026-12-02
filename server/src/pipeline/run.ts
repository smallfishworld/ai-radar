import { collectors } from '../collectors';
import { config } from '../config';
import { store } from '../store';
import type { RunLog, SourceHealth } from '../types';
import { analyzeNewsWithAI, refineDigestWithAI } from '../ai/analyzer';
import { budgetUsed, isAiEnabled, resetBudget } from '../ai/provider';
import { buildDigest, buildWeeklyReport } from './digest';
import { ingestNews, ingestRepos } from './news';
import { dateKey, hoursSince, isoNow, weekKey } from '../utils/text';

let running = false;
let lastRunAt: string | null = null;

export function isRunning(): boolean {
  return running;
}

export function schedulerState() {
  return { running, lastRunAt };
}

function ensureSource(state = store.get(), id: string, name: string, kind: SourceHealth['kind']): SourceHealth {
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

function isDue(health: SourceHealth | undefined, intervalMinutes: number, force: boolean): boolean {
  if (force) return true;
  if (!health?.lastRunAt) return true;
  return hoursSince(health.lastRunAt) * 60 >= intervalMinutes;
}

export async function runCollection(reason: 'schedule' | 'manual' | 'boot'): Promise<RunLog> {
  if (running) {
    return {
      id: 'skipped',
      startedAt: isoNow(),
      finishedAt: isoNow(),
      status: 'ok',
      sources: [],
      newItems: 0,
      aiCalls: 0,
    };
  }
  running = true;
  resetBudget();
  const state = store.get();
  const startedAt = isoNow();
  const run: RunLog = {
    id: `${Date.now()}`,
    startedAt,
    finishedAt: null,
    status: 'running',
    sources: [],
    newItems: 0,
    aiCalls: 0,
  };

  store.mutate((s) => {
    s.meta.lastRunStatus = 'running';
    s.meta.lastRunAt = startedAt;
    s.runs.push(run);
    if (s.runs.length > 40) s.runs = s.runs.slice(-40);
  });

  const force = reason !== 'schedule';
  const collectedNews: Parameters<typeof ingestNews>[1] = [];
  const collectedRepos: Parameters<typeof ingestRepos>[1] = [];
  let failures = 0;

  for (const collector of collectors) {
    if (!isDue(state.sources[collector.id], collector.intervalMinutes, force)) continue;
    const start = Date.now();
    try {
      const result = await collector.run();
      const latencyMs = Date.now() - start;
      const newsItems = result.items ?? [];
      const rooms = result.repos ?? [];
      collectedNews.push(...newsItems);
      collectedRepos.push(...rooms);
      store.mutate((s) => {
        const health = ensureSource(s, collector.id, collector.name, collector.kind);
        health.status = 'ok';
        health.lastRunAt = isoNow();
        health.lastSuccessAt = isoNow();
        health.lastError = null;
        health.itemsLastRun = newsItems.length + rooms.length;
        health.totalItems += newsItems.length + rooms.length;
        health.latencyMs = latencyMs;
        health.consecutiveFailures = 0;
      });
      run.sources.push({
        id: collector.id,
        ok: true,
        items: newsItems.length + rooms.length,
        error: null,
        latencyMs,
      });
      console.log(`[collect] ${collector.id}: +${newsItems.length} news, +${rooms.length} repos (${latencyMs}ms)`);
    } catch (error) {
      failures += 1;
      const latencyMs = Date.now() - start;
      const message = (error as Error).message.slice(0, 300);
      store.mutate((s) => {
        const health = ensureSource(s, collector.id, collector.name, collector.kind);
        health.status = health.lastSuccessAt ? 'degraded' : 'error';
        health.lastRunAt = isoNow();
        health.lastError = message;
        health.itemsLastRun = 0;
        health.latencyMs = latencyMs;
        health.consecutiveFailures += 1;
      });
      run.sources.push({ id: collector.id, ok: false, items: 0, error: message, latencyMs });
      console.warn(`[collect] ${collector.id} failed: ${message}`);
    }
  }

  let created = 0;
  store.mutate((s) => {
    created = ingestNews(s, collectedNews);
    ingestRepos(s, collectedRepos);
  });

  // AI 分析：只对重要度靠前的新条目调用，控制成本
  let aiCalls = 0;
  if (isAiEnabled()) {
    const recent = store
      .get()
      .news.filter((n) => hoursSince(n.collectedAt) < 6)
      .sort((a, b) => b.importance - a.importance)
      .slice(0, 24);
    try {
      aiCalls = await analyzeNewsWithAI(store.get(), recent, 24);
    } catch (error) {
      console.warn('[ai] analysis batch failed:', (error as Error).message);
    }
  }

  // 重建当日精选与周报
  const today = dateKey();
  const digest = buildDigest(store.get(), today);
  if (isAiEnabled()) {
    await refineDigestWithAI(store.get(), digest);
  }
  const report = buildWeeklyReport(store.get(), weekKey());

  store.mutate((s) => {
    s.digests[today] = digest;
    s.reports[report.weekKey] = report;
    run.finishedAt = isoNow();
    run.status = failures === 0 ? 'ok' : failures < collectors.length ? 'partial' : 'failed';
    run.newItems = created;
    run.aiCalls = aiCalls;
    s.meta.lastRunAt = run.finishedAt;
    s.meta.lastRunStatus = run.status;
    s.meta.aiEnabled = isAiEnabled();
    s.meta.aiModel = isAiEnabled() ? config.ai.model : null;
  });

  await store.persist();
  running = false;
  lastRunAt = isoNow();
  console.log(
    `[run] ${reason} finished: status=${run.status} new=${created} aiCalls=${aiCalls} budget=${budgetUsed()}`,
  );
  return run;
}
