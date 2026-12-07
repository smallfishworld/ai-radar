import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyEditorialDrafts,
  articleEvidence,
  buildAnalysisQueue,
  mergeEditorialSubmission,
  type EditorialDrafts,
} from '../server/src/ai/editorial';
import type { NewsItem } from '../server/src/types';

function sampleItem(): NewsItem {
  return {
    id: 'abcdef1234567890',
    title: 'Introducing DeepSeek-V4 open weights model',
    titleZh: null,
    summary: 'DeepSeek released V4 with improved reasoning and coding benchmarks across evaluations.',
    url: 'https://deepseek.com/news/v4',
    source: 'DeepSeek',
    sourceType: 'rss',
    publishedAt: '2026-12-06T05:00:00Z',
    collectedAt: '2026-12-06T06:00:00Z',
    category: 'llm',
    tags: ['DeepSeek'],
    importance: 82,
    heat: 75,
    impact: null,
    outlook: null,
    advice: null,
    analysisMode: 'heuristic',
    analysisConfidence: 0.45,
    alsoReportedBy: [],
    credibility: 90,
    language: 'en',
  };
}

test('editorial queue, evidence verification, and bilingual application work end-to-end', () => {
  const item = sampleItem();
  const empty: EditorialDrafts = { articles: [], reports: [] };
  const queue = buildAnalysisQueue([item], {}, {}, empty, new Date('2026-12-06T08:00:00Z'));

  assert.equal(queue.articles.length, 1);
  assert.equal(queue.articles[0].evidence, articleEvidence(item));

  const submission: EditorialDrafts = {
    articles: [
      {
        id: item.id,
        evidence: queue.articles[0].evidence,
        analysis: {
          titleZh: 'DeepSeek 发布开源权重模型 DeepSeek-V4',
          summary: { zh: 'DeepSeek 发布 V4 开源模型，强化推理与编程基准表现。', en: 'DeepSeek released open-weight model V4 with stronger reasoning and coding.' },
          tags: ['DeepSeek', 'Open Weights'],
          importance: 92,
          impact: { zh: '推动开源推理模型性价比上移。', en: 'Raises the price-performance bar for open reasoning models.' },
          outlook: { zh: '预计社区微调与本地部署将迅速跟进。', en: 'Community fine-tunes and local deployments should follow quickly.' },
          advice: { zh: '建议评估在代码与推理任务中的替代可行性。', en: 'Evaluate as a drop-in option for coding and reasoning tasks.' },
        },
      },
    ],
    reports: [],
  };

  const merged = mergeEditorialSubmission(empty, submission, queue);
  assert.equal(merged.articles.length, 1);

  const applied = applyEditorialDrafts([item], {}, {}, merged);
  assert.equal(applied.articles, 1);
  assert.equal(item.analysisMode, 'ai');
  assert.equal(item.analysisOrigin, 'cloud-task');
  assert.equal(item.summaryEn, 'DeepSeek released open-weight model V4 with stronger reasoning and coding.');

  // Stale / forged evidence must be rejected
  assert.throws(() => {
    mergeEditorialSubmission(
      empty,
      {
        articles: [{ ...submission.articles[0], evidence: '0'.repeat(64) }],
        reports: [],
      },
      queue,
    );
  }, /Duplicate or stale/);

  // Discoveries from ChatGPT web search should merge with batch limit & date validation
  const withDiscovery = mergeEditorialSubmission(
    empty,
    {
      articles: [],
      reports: [],
      discoveries: [
        {
          title: 'Moonshot AI releases Kimi K2.5',
          url: 'https://platform.moonshot.cn/blog/kimi-k2-5',
          source: 'Moonshot AI',
          publishedAt: '2026-12-06T06:00:00Z',
          analysis: submission.articles[0].analysis,
        },
      ],
    },
    queue,
    new Date('2026-12-06T08:00:00Z'),
  );
  assert.equal(withDiscovery.discoveries?.length, 1);
});
