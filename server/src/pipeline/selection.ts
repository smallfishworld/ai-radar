import type { NewsItem } from '../types';

const DAY_MS = 86_400_000;
const MODEL_NAME =
  /\b(?:qwen|gemini|gpt|claude|molmo|glm|minimax|deepseek|grok|kimi|llama|mistral)[ -]*(?:[a-z]+[ -]*)?\d/i;
const MODEL_EVENT =
  /\b(?:introduc\w*|unveil\w*|launch\w*|release\w*|welcome|open.weights|new model)\b/i;
const RESEARCH_EVENT =
  /\b(?:benchmarks?|research|scientific|technical report|study|evaluation|evals|leaderboard|paper)\b/i;
const INDUSTRY_EVENT =
  /\b(?:partnership|partners with|governance|procurement|regulat\w*|policy|funding|acquisition|invest\w*|datacenters?|data centers?|roll(?:ing)? out|now available|adoption|capacity)\b/i;
const LOW_SIGNAL =
  /^(?:the download:|ask hn:)|holiday trends|latest ai news we announced|prompts to try/i;

export type EditorialTopic = 'model' | 'research' | 'industry' | 'release' | 'other';

export interface SelectedCandidate {
  item: NewsItem;
  topic: EditorialTopic;
  score: number;
  project?: string;
  relatedVersions?: { title: string; url: string; publishedAt: string; summary: string }[];
}

export function releaseProject(item: NewsItem): string | null {
  const project = item.url?.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases(?:\/|$)/i)?.[1];
  if (project) return project.toLowerCase();
  if (item.source === 'GitHub Releases') {
    const match = item.title.match(/^([^\s/]+\/[^\s/]+)/);
    if (match) return match[1].toLowerCase();
  }
  return null;
}

function classifyEditorialTopic(item: NewsItem): Exclude<EditorialTopic, 'release'> | null {
  const title = item.title;
  const evidence = `${title} ${item.summary}`;
  if (LOW_SIGNAL.test(title)) return null;
  if (
    (MODEL_NAME.test(title) && (MODEL_EVENT.test(title) || /:\s/.test(title))) ||
    (MODEL_EVENT.test(title) && /\bmodel\b/i.test(title) && !/\b(?:api|cli|model training control)\b/i.test(title))
  ) {
    return 'model';
  }
  if (item.source === 'arXiv' || item.source === 'Hugging Face Daily Papers' || item.category === 'research' || RESEARCH_EVENT.test(evidence)) {
    return 'research';
  }
  if (INDUSTRY_EVENT.test(evidence) || ['policy', 'business', 'chip'].includes(item.category)) {
    return 'industry';
  }
  if ((item.summary ?? '').length >= 80) return 'other';
  return null;
}

const TOPIC_TIER: Record<Exclude<EditorialTopic, 'release'>, number> = {
  model: 90,
  research: 80,
  industry: 70,
  other: 45,
};

/**
 * 吸收 open-ai-radar 的高信号筛选策略：
 * 1. 按 model > research > industry > other 分层，结合规则 importance；
 * 2. 同一来源每批最多占 2 个候选名额，避免高频源垄断；
 * 3. GitHub Releases 按项目合并，只选最新版本，且 3 天内已分析过的项目进入冷却期。
 */
export function selectEditorialCandidates(
  news: NewsItem[],
  now: Date,
  eligible: (item: NewsItem) => boolean,
  maxRegular = 27,
  maxPerSource = 4,
): SelectedCandidate[] {
  const nowMs = now.getTime();
  const releases = new Map<string, { item: NewsItem; time: number }[]>();
  const signals: SelectedCandidate[] = [];

  for (const item of news) {
    const time = Date.parse(item.publishedAt);
    if (!(time >= nowMs - 7 * DAY_MS && time <= nowMs + DAY_MS)) continue;

    const project = releaseProject(item);
    if (project) {
      if (!releases.has(project)) releases.set(project, []);
      releases.get(project)!.push({ item, time });
      continue;
    }

    if (!eligible(item)) continue;
    const topic = classifyEditorialTopic(item);
    if (!topic) continue;

    const recencyBonus = Math.max(0, (time - (nowMs - 7 * DAY_MS)) / DAY_MS);
    const score = TOPIC_TIER[topic] * 0.5 + item.importance * 0.5 + recencyBonus;
    signals.push({ item, topic, score });
  }

  const selected: SelectedCandidate[] = [];
  const bySource = new Map<string, number>();
  for (const entry of signals.sort((a, b) => b.score - a.score)) {
    const count = bySource.get(entry.item.source) ?? 0;
    if (count >= maxPerSource) continue;
    bySource.set(entry.item.source, count + 1);
    selected.push(entry);
    if (selected.length >= maxRegular) break;
  }

  const releaseOptions: (SelectedCandidate & { time: number })[] = [];
  for (const [project, entries] of releases) {
    const ordered = entries.sort((a, b) => b.time - a.time);
    const [head, ...older] = ordered;
    if (
      !eligible(head.item) ||
      ordered.some(({ item, time }) => item.analysisMode === 'ai' && time >= nowMs - 3 * DAY_MS)
    ) {
      continue;
    }
    if ((head.item.summary ?? '').length < 40) continue;
    releaseOptions.push({
      item: head.item,
      topic: 'release',
      score: head.item.importance,
      project,
      time: head.time,
      relatedVersions: older.slice(0, 3).map(({ item }) => ({
        title: item.title,
        url: item.url,
        publishedAt: item.publishedAt,
        summary: item.summary,
      })),
    });
  }

  for (const rel of releaseOptions.sort((a, b) => b.time - a.time).slice(0, 3)) {
    const { time: _time, ...candidate } = rel;
    selected.push(candidate);
  }

  return selected;
}
