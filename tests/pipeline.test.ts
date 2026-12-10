import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDigest, selectDailyItems } from '../server/src/pipeline/digest';
import { beijingDay } from '../server/src/utils/text';
import { extractEntityKey, ingestNews } from '../server/src/pipeline/news';
import { selectEditorialCandidates } from '../server/src/pipeline/selection';
import { buildLlmsTxt, buildRssFeed } from '../server/src/pipeline/feeds-out';
import { selectUnsentItems } from '../server/src/pipeline/notify';
import type { Digest, NewsItem, StoreState } from '../server/src/types';

function emptyState(): StoreState {
  return {
    schema: 2,
    meta: {
      createdAt: new Date().toISOString(),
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
}

function digestFixture(records: [string, string][]): StoreState {
  const state = emptyState();
  state.news = records.map(([id, publishedAt]) => ({
    id, publishedAt, title: id, titleZh: null, summary: id,
    url: `https://example.com/${id}`, source: 'Test', sourceType: 'rss',
    collectedAt: publishedAt, category: 'llm', tags: [],
    importance: 80, heat: 60, impact: null, outlook: null, advice: null,
    analysisMode: 'heuristic', analysisConfidence: 0.5,
    alsoReportedBy: [], credibility: 90, language: 'en',
  }));
  return state;
}

test('scheduled Beijing digest keeps picks before and after UTC midnight', () => {
  const state = digestFixture([
    ['fresh', '2026-12-09T19:00:00Z'],
    ['fallback', '2026-12-08T00:00:00Z'],
    ['stale', '2026-12-05T19:00:00Z'],
  ]);
  for (const instant of ['2026-12-09T23:43:30Z', '2026-12-10T00:01:00Z']) {
    const now = new Date(instant);
    const digest = buildDigest(state, beijingDay(now), +now, 'beijing');
    assert.equal(digest.date, '2026-12-10');
    assert.equal(digest.generatedAt, now.toISOString());
    assert.deepEqual(digest.itemIds, ['fresh', 'fallback']);
  }
});

test('historical digest uses half-open midnight bounds in the chosen calendar', () => {
  const state = digestFixture([
    ['before-beijing', '2026-12-09T15:59:59.999Z'],
    ['beijing-start', '2026-12-09T16:00:00Z'],
    ['utc-start', '2026-12-10T00:00:00Z'],
    ['before-beijing-end', '2026-12-10T15:59:59.999Z'],
    ['beijing-end', '2026-12-10T16:00:00Z'],
    ['utc-end', '2026-12-11T00:00:00Z'],
  ]);
  const now = Date.parse('2026-12-12T04:00:00Z');
  assert.deepEqual(selectDailyItems(state, '2026-12-10', now, 'beijing').map((item) => item.id),
    ['beijing-start', 'utc-start', 'before-beijing-end']);
  assert.deepEqual(selectDailyItems(state, '2026-12-10', now).map((item) => item.id),
    ['utc-start', 'before-beijing-end', 'beijing-end']);
});

test('extractEntityKey detects cross-language model launch entities', () => {
  assert.equal(extractEntityKey('OpenAI introduces GPT-5 with native reasoning'), 'gpt:5');
  assert.equal(extractEntityKey('重磅！OpenAI 正式发布 GPT-5 模型'), 'gpt:5');
  assert.equal(extractEntityKey('DeepSeek 开源 DeepSeek-R2 推理模型'), 'deepseek:r2');
  assert.equal(extractEntityKey('Weekly podcast about developer workflows'), null);
});

test('ingestNews merges cross-language launch coverage and enriches titleZh', () => {
  const state = emptyState();
  const now = Date.parse('2026-12-06T08:00:00Z');
  const created = ingestNews(
    state,
    [
      {
        title: 'OpenAI introduces GPT-5 with native reasoning',
        url: 'https://openai.com/news/gpt-5',
        summary: 'OpenAI announced GPT-5 today.',
        publishedAt: '2026-12-06T06:00:00Z',
        source: 'OpenAI Blog',
        sourceType: 'rss',
      },
      {
        title: '重磅！OpenAI 正式发布 GPT-5 模型',
        url: 'https://www.qbitai.com/2026/12/gpt-5',
        summary: '量子位报道 OpenAI 发布 GPT-5。',
        publishedAt: '2026-12-06T07:00:00Z',
        source: '量子位',
        sourceType: 'rss',
      },
    ],
    now,
  );

  assert.equal(created, 1);
  assert.equal(state.news.length, 1);
  assert.deepEqual(state.news[0].alsoReportedBy, ['量子位']);
  assert.equal(state.news[0].titleZh, '重磅！OpenAI 正式发布 GPT-5 模型');
});

test('selectEditorialCandidates enforces per-source quota and release cooldown', () => {
  const now = new Date('2026-12-06T08:00:00Z');
  const makeItem = (overrides: Partial<NewsItem>): NewsItem => ({
    id: Math.random().toString(16).slice(2, 18),
    title: 'Sample AI model release',
    titleZh: null,
    summary: 'Detailed factual announcement about a new AI architecture and benchmark improvements across tasks.',
    url: 'https://example.com/' + Math.random(),
    source: 'OpenAI Blog',
    sourceType: 'rss',
    publishedAt: '2026-12-06T04:00:00Z',
    collectedAt: '2026-12-06T05:00:00Z',
    category: 'llm',
    tags: ['LLM'],
    importance: 85,
    heat: 70,
    impact: null,
    outlook: null,
    advice: null,
    analysisMode: 'heuristic',
    analysisConfidence: 0.5,
    alsoReportedBy: [],
    credibility: 95,
    language: 'en',
    ...overrides,
  });

  const news: NewsItem[] = [
    makeItem({ id: 'a1', title: 'Introducing GPT-5.1 model', source: 'OpenAI Blog' }),
    makeItem({ id: 'a2', title: 'Introducing GPT-5.2 model', source: 'OpenAI Blog' }),
    makeItem({ id: 'a3', title: 'Introducing GPT-5.3 model', source: 'OpenAI Blog' }),
    makeItem({
      id: 'rel-new',
      title: 'ollama/ollama 发布 v0.9.1',
      url: 'https://github.com/ollama/ollama/releases/tag/v0.9.1',
      source: 'GitHub Releases',
      publishedAt: '2026-12-06T06:00:00Z',
    }),
    makeItem({
      id: 'rel-old',
      title: 'ollama/ollama 发布 v0.9.0',
      url: 'https://github.com/ollama/ollama/releases/tag/v0.9.0',
      source: 'GitHub Releases',
      publishedAt: '2026-12-05T06:00:00Z',
      analysisMode: 'ai',
    }),
  ];

  const selected = selectEditorialCandidates(news, now, (i) => i.analysisMode !== 'ai', 9, 2);
  const openaiCount = selected.filter((c) => c.item.source === 'OpenAI Blog').length;
  assert.equal(openaiCount, 2, 'per-source quota should cap at 2');
  assert.equal(
    selected.some((c) => c.item.id === 'rel-new'),
    false,
    'release project analyzed within 3 days should be in cooldown',
  );
});

test('buildRssFeed and buildLlmsTxt produce valid outputs', () => {
  const item: NewsItem = {
    id: '1234567890abcdef',
    title: 'Anthropic & OpenAI <Benchmark>',
    titleZh: '基准评测更新',
    summary: 'Factual summary text.',
    url: 'https://example.com/post?a=1&b=2',
    source: 'OpenAI Blog',
    sourceType: 'rss',
    publishedAt: '2026-12-06T06:00:00Z',
    collectedAt: '2026-12-06T07:00:00Z',
    category: 'llm',
    tags: ['LLM'],
    importance: 90,
    heat: 80,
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
    insight: '今日主线 [1]。',
    coverage: { itemCount: 1, sourceCount: 1, categories: { llm: 1 }, rangeHours: 24 },
    generatedAt: '2026-12-06T08:00:00Z',
    mode: 'heuristic',
  };

  const xml = buildRssFeed([item], 'https://smallfishworld.github.io/ai-radar/', '2026-12-06T08:00:00Z');
  assert.ok(xml.includes('<rss version="2.0"'));
  assert.ok(xml.includes('&amp;'));
  assert.ok(!xml.includes('<Benchmark>'));

  const llms = buildLlmsTxt({
    siteUrl: 'https://smallfishworld.github.io/ai-radar/',
    updatedAt: '2026-12-06T08:00:00Z',
    digest,
    picks: [item],
    repos: [],
    models: [],
  });
  assert.ok(llms.includes('# AI Radar'));
  assert.ok(llms.includes('基准评测更新'));
});

test('selectUnsentItems deduplicates previously notified IDs and respects threshold', () => {
  const make = (id: string, importance: number): NewsItem => ({
    id,
    title: `Item ${id}`,
    titleZh: null,
    summary: 'Summary',
    url: `https://example.com/${id}`,
    source: 'OpenAI Blog',
    sourceType: 'rss',
    publishedAt: '2026-12-06T06:00:00Z',
    collectedAt: '2026-12-06T07:00:00Z',
    category: 'llm',
    tags: [],
    importance,
    heat: 70,
    impact: null,
    outlook: null,
    advice: null,
    analysisMode: 'heuristic',
    analysisConfidence: 0.5,
    alsoReportedBy: [],
    credibility: 90,
    language: 'en',
  });

  const picks = [make('a', 90), make('b', 82), make('c', 60), make('d', 88)];
  const unsent = selectUnsentItems(picks, ['a'], 75, 5);
  assert.deepEqual(
    unsent.map((i) => i.id),
    ['b', 'd'],
  );
});
