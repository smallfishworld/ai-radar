import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { Digest, NewsItem, Repo, WeeklyReport } from '../types';
import { selectEditorialCandidates } from '../pipeline/selection';
import {
  applyBilingualAnalysis,
  applyRepoAnalysis,
  BilingualAnalysisSchema,
  RepoAnalysisSchema,
} from './analyzer';

const fingerprint = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

const sha256Hex = z.string().regex(/^[a-f0-9]{64}$/);
const reportIdSchema = z.string().regex(/^(daily-\d{4}-\d{2}-\d{2}|weekly-\d{4}-W\d{2})$/);
const digestText = z.string().trim().min(8).max(2000);

export const DiscoverySchema = z.object({
  title: z.string().trim().min(6).max(220),
  url: z
    .string()
    .trim()
    .url()
    .refine((u) => {
      try {
        const parsed = new URL(u);
        return (
          parsed.protocol === 'https:' &&
          !parsed.username &&
          !parsed.password &&
          !['localhost', '127.0.0.1'].includes(parsed.hostname)
        );
      } catch {
        return false;
      }
    }, 'Discovery URL must be a public HTTPS link'),
  source: z.string().trim().min(2).max(50),
  publishedAt: z
    .string()
    .trim()
    .refine((v) => Number.isFinite(Date.parse(v)), 'Invalid publishedAt date')
    .transform((v) => new Date(Date.parse(v)).toISOString()),
  analysis: BilingualAnalysisSchema,
});

export type EditorialDiscovery = z.infer<typeof DiscoverySchema>;

export const EditorialSubmissionSchema = z
  .object({
    articles: z
      .array(
        z.object({
          id: z.string().min(8).max(32),
          evidence: sha256Hex,
          analysis: BilingualAnalysisSchema,
        }),
      )
      .max(500),
    reports: z
      .array(
        z.object({
          id: reportIdSchema,
          evidence: sha256Hex,
          summary: z.object({ zh: digestText, en: digestText }),
        }),
      )
      .max(100),
    repos: z
      .array(
        z.object({
          id: z.string().min(3).max(120),
          evidence: sha256Hex,
          analysis: RepoAnalysisSchema,
        }),
      )
      .max(300)
      .optional(),
    discoveries: z.array(DiscoverySchema).max(150).optional(),
  })
  .strict();

export type EditorialDrafts = z.infer<typeof EditorialSubmissionSchema>;

export interface AnalysisQueue {
  generatedAt: string;
  articles: {
    id: string;
    evidence: string;
    title: string;
    source: string;
    url: string;
    excerpt: string;
    publishedAt: string;
    topic: string;
    project?: string;
    relatedVersions?: { title: string; url: string; publishedAt: string; summary: string }[];
  }[];
  reports: {
    id: string;
    evidence: string;
    kind: 'daily' | 'weekly';
    basis: { title: string; url: string; source: string }[];
  }[];
  repos?: {
    id: string;
    evidence: string;
    fullName: string;
    description: string;
    language: string | null;
    stars: number;
    topics: string[];
    url: string;
  }[];
}

export function repoEvidence(repo: Pick<Repo, 'fullName' | 'description' | 'url'>): string {
  return fingerprint([repo.fullName, repo.description, repo.url]);
}

export function articleEvidence(item: Pick<NewsItem, 'id' | 'title' | 'source' | 'url'>): string {
  return fingerprint([item.id, item.title, item.source, item.url]);
}

export function digestEvidence(digest: Digest): string {
  return fingerprint([
    'daily',
    digest.date,
    (digest.basis ?? []).map((b) => [b.url, b.title, b.source]),
  ]);
}

export function weeklyEvidence(report: WeeklyReport): string {
  return fingerprint([
    'weekly',
    report.weekKey,
    (report.basis ?? []).map((b) => [b.url, b.title, b.source]),
  ]);
}

/**
 * 将已校验的云端任务分析结果回填到新闻与报告中（不覆盖更高优先级的 model-api 结果）。
 */
export function applyEditorialDrafts(
  news: NewsItem[],
  digests: Record<string, Digest>,
  weekly: Record<string, WeeklyReport>,
  drafts: EditorialDrafts,
  repos: Repo[] = [],
): { articles: number; reports: number; repos: number } {
  let articles = 0;
  let reports = 0;
  let repoCount = 0;
  const byId = new Map(drafts.articles.map((d) => [d.id, d]));

  for (const item of news) {
    const draft = byId.get(item.id);
    if (!draft) continue;
    if (item.analysisOrigin === 'model-api') continue;
    if (articleEvidence(item) !== draft.evidence) continue;
    applyBilingualAnalysis(item, draft.analysis, 'cloud-task');
    articles += 1;
  }

  for (const draft of drafts.reports) {
    if (draft.id.startsWith('daily-')) {
      const date = draft.id.slice('daily-'.length);
      const digest = digests[date];
      if (!digest || digest.origin === 'model-api') continue;
      if (digestEvidence(digest) !== draft.evidence) continue;
      digest.insight = draft.summary.zh;
      digest.insightEn = draft.summary.en;
      digest.mode = 'ai';
      digest.origin = 'cloud-task';
      reports += 1;
    } else if (draft.id.startsWith('weekly-')) {
      const weekKey = draft.id.slice('weekly-'.length);
      const report = weekly[weekKey];
      if (!report || report.origin === 'model-api') continue;
      if (weeklyEvidence(report) !== draft.evidence) continue;
      report.summary = draft.summary.zh;
      report.summaryEn = draft.summary.en;
      report.mode = 'ai';
      report.origin = 'cloud-task';
      reports += 1;
    }
  }

  const repoById = new Map((drafts.repos ?? []).map((r) => [r.id, r]));
  for (const repo of repos) {
    const draft = repoById.get(repo.fullName);
    if (!draft || repo.analysisMode === 'ai') continue;
    if (repoEvidence(repo) !== draft.evidence) continue;
    applyRepoAnalysis(repo, draft.analysis);
    repoCount += 1;
  }

  return { articles, reports, repos: repoCount };
}

/**
 * 构建公开的待分析队列 analysis-queue.json，供 ChatGPT / Gemini 云端定时任务读取。
 */
export function buildAnalysisQueue(
  news: NewsItem[],
  digests: Record<string, Digest>,
  weekly: Record<string, WeeklyReport>,
  drafts: EditorialDrafts,
  now = new Date(),
  repos: Repo[] = [],
): AnalysisQueue {
  const seenArticleEvidence = new Set(drafts.articles.map((d) => d.evidence));
  const seenReportEvidence = new Set(drafts.reports.map((d) => d.evidence));
  const seenRepoEvidence = new Set((drafts.repos ?? []).map((d) => d.evidence));

  const candidates = selectEditorialCandidates(
    news,
    now,
    (item) => item.analysisMode !== 'ai' && !seenArticleEvidence.has(articleEvidence(item)),
  );

  const reportQueue: AnalysisQueue['reports'] = [];
  const latestDigests = Object.values(digests)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  for (const d of latestDigests) {
    if (d.mode === 'ai' || !d.basis?.length) continue;
    const ev = digestEvidence(d);
    if (seenReportEvidence.has(ev)) continue;
    reportQueue.push({
      id: `daily-${d.date}`,
      evidence: ev,
      kind: 'daily',
      basis: d.basis.map(({ title, url, source }) => ({ title, url, source })),
    });
    if (reportQueue.length >= 2) break;
  }

  const latestWeekly = Object.values(weekly)
    .sort((a, b) => b.weekKey.localeCompare(a.weekKey))[0];
  if (latestWeekly && latestWeekly.mode !== 'ai' && latestWeekly.basis?.length) {
    const ev = weeklyEvidence(latestWeekly);
    if (!seenReportEvidence.has(ev) && reportQueue.length < 3) {
      reportQueue.push({
        id: `weekly-${latestWeekly.weekKey}`,
        evidence: ev,
        kind: 'weekly',
        basis: latestWeekly.basis.map(({ title, url, source }) => ({ title, url, source })),
      });
    }
  }

  const repoQueue = repos
    .slice()
    .sort((a, b) => b.stars - a.stars)
    .filter((r) => r.analysisMode !== 'ai' && !seenRepoEvidence.has(repoEvidence(r)))
    .slice(0, 20)
    .map((r) => ({
      id: r.fullName,
      evidence: repoEvidence(r),
      fullName: r.fullName,
      description: r.description,
      language: r.language,
      stars: r.stars,
      topics: r.topics,
      url: r.url,
    }));

  return {
    generatedAt: now.toISOString(),
    articles: candidates.map(({ item, topic, project, relatedVersions }) => ({
      id: item.id,
      evidence: articleEvidence(item),
      title: item.title,
      source: item.source,
      url: item.url,
      excerpt: item.summary,
      publishedAt: item.publishedAt,
      topic,
      ...(project ? { project, relatedVersions } : {}),
    })),
    reports: reportQueue,
    repos: repoQueue,
  };
}

/**
 * 合并外部云端任务提交的 JSON：严格校验批量上限、重复提交与 SHA-256 证据指纹。
 */
export function mergeEditorialSubmission(
  existing: EditorialDrafts,
  incoming: EditorialDrafts,
  queue: AnalysisQueue,
  now = new Date(),
): EditorialDrafts {
  const incomingRepos = incoming.repos ?? [];
  const incomingDiscoveries = incoming.discoveries ?? [];
  if (
    !incoming.articles.length &&
    !incoming.reports.length &&
    !incomingRepos.length &&
    !incomingDiscoveries.length
  ) {
    throw new Error('No analysis entries to import');
  }

  if (incomingDiscoveries.length > 15) {
    throw new Error('Submission exceeds discovery batch limit (15)');
  }
  const nowMs = now.getTime();
  const validDiscoveries = incomingDiscoveries.filter((d) => {
    const t = Date.parse(d.publishedAt);
    return Number.isFinite(t) && t >= nowMs - 7 * 86_400_000 && t <= nowMs + 86_400_000;
  });

  const mergeList = <T extends { id: string; evidence: string }>(
    prevList: T[],
    nextList: T[],
    queueList: { id: string; evidence: string }[],
    batchLimit: number,
    maxKeep: number,
  ): T[] => {
    if (nextList.length > batchLimit) {
      throw new Error(`Submission exceeds batch limit (${batchLimit})`);
    }
    const validEvidence = new Map(queueList.map((e) => [e.id, e.evidence]));
    const updates = new Map<string, T>();
    for (const entry of nextList) {
      if (updates.has(entry.id) || validEvidence.get(entry.id) !== entry.evidence) {
        throw new Error('Duplicate or stale analysis submission. Fetch the latest analysis-queue.json first.');
      }
      updates.set(entry.id, entry);
    }
    const merged = new Map(prevList.map((e) => [e.id, e]));
    for (const [id, entry] of updates) {
      merged.delete(id);
      merged.set(id, entry);
    }
    return [...merged.values()].slice(-maxKeep);
  };

  const mergedDiscoveries = new Map((existing.discoveries ?? []).map((d) => [d.url, d]));
  for (const d of validDiscoveries) {
    mergedDiscoveries.delete(d.url);
    mergedDiscoveries.set(d.url, d);
  }

  return {
    articles: mergeList(existing.articles, incoming.articles, queue.articles, 30, 500),
    reports: mergeList(existing.reports, incoming.reports, queue.reports, 5, 100),
    repos: mergeList(existing.repos ?? [], incomingRepos, queue.repos ?? [], 20, 300),
    discoveries: [...mergedDiscoveries.values()].slice(-150),
  };
}
