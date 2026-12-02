import { credibilityOf } from '../config';
import type { NewsItem, Repo, StoreState } from '../types';
import {
  clamp,
  dateKey,
  extractiveSummary,
  hashId,
  normalizeUrl,
  titleSimilarity,
  truncate,
} from '../utils/text';
import { classify, extractTags, techSignal } from './classify';
import { scoreItem } from './score';
import type { RawItem } from '../collectors/types';

function detectLanguage(text: string): 'en' | 'zh' | 'other' {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  if (cjk > text.length * 0.15) return 'zh';
  return 'en';
}

export function makeNewsItem(raw: RawItem, now = Date.now()): NewsItem {
  const url = normalizeUrl(raw.url);
  const combined = `${raw.title} ${raw.summary}`;
  const { category } = classify(combined, raw.suggestedCategory);
  const tags = [...new Set([...(raw.tags ?? []), ...extractTags(combined)])].slice(0, 6);
  const credibility = credibilityOf(raw.source);
  const score = scoreItem({
    credibility,
    publishedAt: raw.publishedAt,
    signal: techSignal(combined),
    engagement: raw.engagement,
    now,
  });

  return {
    id: hashId(url),
    title: truncate(raw.title, 220),
    titleZh: null,
    summary: extractiveSummary(raw.summary || raw.title, 220),
    url,
    source: raw.source,
    sourceType: raw.sourceType,
    publishedAt: raw.publishedAt,
    collectedAt: new Date(now).toISOString(),
    category,
    tags,
    importance: score.importance,
    heat: score.heat,
    impact: null,
    outlook: null,
    advice: null,
    analysisMode: 'heuristic',
    analysisConfidence: 0.45,
    alsoReportedBy: [],
    credibility,
    language: raw.language ?? detectLanguage(combined),
  };
}

const THREE_DAYS = 72 * 36e5;

export function ingestNews(state: StoreState, items: RawItem[], now = Date.now()): number {
  const existingIds = new Set(state.news.map((n) => n.id));
  let created = 0;

  for (const raw of items) {
    const item = makeNewsItem(raw, now);
    if (existingIds.has(item.id)) continue;

    // 跨来源相似事件聚合：同一事件的多篇报道合并为一条，并提升重要度
    const similar = state.news.find(
      (n) =>
        Math.abs(Date.parse(n.publishedAt) - Date.parse(item.publishedAt)) < THREE_DAYS &&
        titleSimilarity(n.title, item.title) >= 0.62,
    );
    if (similar) {
      if (similar.source !== item.source && !similar.alsoReportedBy.includes(item.source)) {
        similar.alsoReportedBy.push(item.source);
        similar.importance = clamp(similar.importance + 4);
        similar.heat = clamp(similar.heat + 3);
      }
      existingIds.add(item.id);
      continue;
    }

    state.news.push(item);
    existingIds.add(item.id);
    created += 1;
  }
  return created;
}

/**
 * 取与目标日期最接近、且落在容差窗口内的快照。
 * 容差保证“今日新增/近 7 天新增”标签与实际间隔一致，不会把 6 天的增长当作今日增长。
 */
function snapshotValue(repo: Repo, targetDaysAgo: number, toleranceDays: number): number | null {
  if (repo.snapshots.length === 0) return null;
  const target = Date.now() - targetDaysAgo * 864e5;
  const tolerance = toleranceDays * 864e5;
  const today = dateKey();
  const candidates = repo.snapshots
    // 今日快照不能作为增长基准，否则会得到恒为 0 的“增长”
    .filter((s) => s.date !== today)
    .map((s) => ({ stars: s.stars, distance: Math.abs(Date.parse(s.date) - target) }))
    .filter((c) => c.distance <= tolerance)
    .sort((a, b) => a.distance - b.distance);
  return candidates[0]?.stars ?? null;
}

export function recomputeGrowth(repos: Repo[]): void {
  for (const repo of repos) {
    const dayBase = snapshotValue(repo, 1, 1);
    const weekBase = snapshotValue(repo, 7, 3);
    // 没有对应日期附近的快照时保持 null，绝不虚构增长数据
    repo.growthDay = dayBase == null ? null : repo.stars - dayBase;
    repo.growthWeek = weekBase == null ? null : repo.stars - weekBase;
  }
}

export function ingestRepos(state: StoreState, incoming: Repo[]): number {
  let updated = 0;
  const today = dateKey();

  for (const repo of incoming) {
    const existing = state.repos.find((r) => r.id === repo.id);
    if (!existing) {
      state.repos.push(repo);
      updated += 1;
      continue;
    }

    const todaySnapshot = existing.snapshots.find((s) => s.date === today);
    if (todaySnapshot) {
      todaySnapshot.stars = repo.stars;
      todaySnapshot.forks = repo.forks;
    } else {
      existing.snapshots.push({ date: today, stars: repo.stars, forks: repo.forks });
    }
    // 只保留 120 天快照，避免无限增长
    existing.snapshots = existing.snapshots
      .filter((s) => (Date.now() - Date.parse(s.date)) < 120 * 864e5)
      .sort((a, b) => (a.date < b.date ? -1 : 1));

    existing.stars = repo.stars;
    existing.forks = repo.forks;
    existing.description = repo.description || existing.description;
    existing.language = repo.language ?? existing.language;
    existing.license = repo.license ?? existing.license;
    existing.topics = repo.topics.length ? repo.topics : existing.topics;
    existing.pushedAt = repo.pushedAt;
    existing.activity = repo.activity;
    existing.url = repo.url;

    recomputeGrowth([existing]);
    updated += 1;
  }

  // 价值分析：仅在存在可验证信号时生成结构化判断
  for (const repo of state.repos) {
    if (repo.valueAnalysis) continue;
    const bits: string[] = [];
    bits.push(`累计 ${repo.stars.toLocaleString('en-US')} Star、${repo.forks.toLocaleString('en-US')} Fork`);
    if (repo.growthWeek != null) bits.push(`近 7 天新增 ${repo.growthWeek.toLocaleString('en-US')} Star`);
    if (repo.language) bits.push(`主要语言 ${repo.language}`);
    if (repo.license) bits.push(`许可证 ${repo.license}`);
    const activityText =
      repo.activity === 'very-active'
        ? '仓库仍在高频更新'
        : repo.activity === 'active'
          ? '仓库保持活跃维护'
          : repo.activity === 'moderate'
            ? '更新节奏正常'
            : '更新频率较低';
    bits.push(activityText);
    const focus = repo.topics.slice(0, 3).join(' / ');
    repo.valueAnalysis = `${bits.join('，')}${focus ? `；主要方向：${focus}` : ''}。`;
  }

  state.repos = state.repos
    .sort((a, b) => b.stars - a.stars)
    .slice(0, 200);
  return updated;
}
