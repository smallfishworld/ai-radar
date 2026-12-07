import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  applySnapshotGrowth,
  beijingDay,
  offsetDay,
  readJsonFile,
  writeJsonAtomic,
  writeStaticShards,
} from '../server/src/pipeline/static-output';
import type { Digest, HistoryIndexEntry, NewsItem, Repo, WeeklyReport } from '../server/src/types';

test('beijingDay and offsetDay compute Asia/Shanghai dates deterministically', () => {
  const d = new Date('2026-12-05T17:00:00Z'); // 2026-12-06 01:00 UTC+8
  assert.equal(beijingDay(d), '2026-12-06');
  assert.equal(offsetDay('2026-12-06', -1), '2026-12-05');
  assert.equal(offsetDay('2026-12-06', -7), '2026-11-29');
});

test('writeStaticShards writes sharded files and computes real snapshot growth', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'ai-radar-test-'));
  try {
    // Seed yesterday's snapshot
    await writeJsonAtomic(path.join(tmpDir, 'history', '2026-12-05.json'), {
      day: '2026-12-05',
      updatedAt: '2026-12-05T08:00:00Z',
      health: [],
      repos: [{ id: 'acme/ai', fullName: 'acme/ai', stars: 1000, forks: 100 }],
      newsCount: 1,
    });

    const repo: Repo = {
      id: 'acme/ai',
      fullName: 'acme/ai',
      name: 'ai',
      description: 'Test AI repo',
      url: 'https://github.com/acme/ai',
      stars: 1125,
      forks: 120,
      language: 'TypeScript',
      license: 'MIT',
      topics: ['ai'],
      createdAt: '2026-01-01T00:00:00Z',
      pushedAt: '2026-12-06T00:00:00Z',
      activity: 'very-active',
      valueAnalysis: null,
      snapshots: [],
      growthDay: null,
      growthWeek: null,
      discoveredAt: '2026-12-05T00:00:00Z',
    };

    const grown = await applySnapshotGrowth(tmpDir, [repo], '2026-12-06');
    assert.equal(grown[0].growthDay, 125);
    assert.equal(grown[0].growthWeek, null);

    const item: NewsItem = {
      id: '1111222233334444',
      title: 'Test Signal',
      titleZh: '测试信号',
      summary: 'Summary',
      url: 'https://example.com/1',
      source: 'OpenAI Blog',
      sourceType: 'rss',
      publishedAt: '2026-12-06T02:00:00Z',
      collectedAt: '2026-12-06T03:00:00Z',
      category: 'llm',
      tags: ['OpenAI'],
      importance: 88,
      heat: 72,
      impact: null,
      outlook: null,
      advice: null,
      analysisMode: 'heuristic',
      analysisConfidence: 0.5,
      alsoReportedBy: [],
      credibility: 96,
      language: 'en',
    };

    const digest: Digest = {
      date: '2026-12-06',
      itemIds: [item.id],
      headlineId: item.id,
      insight: 'Insight [1]',
      coverage: { itemCount: 1, sourceCount: 1, categories: { llm: 1 }, rangeHours: 24 },
      generatedAt: '2026-12-06T08:00:00Z',
      mode: 'heuristic',
    };

    const weeklyReport: WeeklyReport = {
      weekKey: '2026-W49',
      title: '2026-W49',
      summary: 'Weekly summary [1]',
      bullets: [],
      topTags: [],
      coverageNote: '1 item',
      generatedAt: '2026-12-06T08:00:00Z',
      mode: 'heuristic',
    };

    const { latest } = await writeStaticShards({
      dataDir: tmpDir,
      now: new Date('2026-12-06T08:00:00Z'),
      news: [item],
      repos: [repo],
      models: [],
      tools: [],
      sources: [],
      digest,
      weeklyReport,
      analysisMode: 'aggregate',
      aiEnabled: false,
      aiModel: null,
      lastRunStatus: 'ok',
      runs: [],
    });

    assert.equal(latest.repos[0].growthDay, 125);
    const idx = await readJsonFile<Record<string, HistoryIndexEntry>>(path.join(tmpDir, 'history-index.json'), {});
    assert.equal(idx['2026-12-06'].count, 1);
    assert.equal(idx['2026-12-06'].vendors.OpenAI, 1);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
