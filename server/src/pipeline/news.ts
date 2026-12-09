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
    summaryEn: null,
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
    impactEn: null,
    outlook: null,
    outlookEn: null,
    advice: null,
    adviceEn: null,
    analysisMode: 'heuristic',
    analysisOrigin: 'heuristic',
    analysisConfidence: 0.45,
    alsoReportedBy: [],
    credibility,
    language: raw.language ?? detectLanguage(combined),
    ...(raw.paperMeta ? { paperMeta: raw.paperMeta } : {}),
  };
}

const ENTITY_PATTERNS: [string, RegExp][] = [
  ['gpt', /\bgpt[-\s]?(\d+(?:\.\d+)?(?:\s?(?:mini|nano|pro|turbo|o))?)\b/i],
  ['o-series', /\bopenai\s+o(\d+(?:[-\s]mini|[-\s]pro)?)\b/i],
  ['claude', /\bclaude[-\s]?(\d+(?:\.\d+)?(?:\s?(?:opus|sonnet|haiku))?)\b/i],
  ['gemini', /\bgemini[-\s]?(\d+(?:\.\d+)?(?:\s?(?:pro|flash|ultra|nano))?)\b/i],
  ['deepseek', /\bdeepseek[-\s]?([vr]\d+(?:\.\d+)?|coder|prover)\b/i],
  ['qwen', /\bqwen[-\s]?(\d+(?:\.\d+)?(?:[-\s]?coder|[-\s]?vl|[-\s]?max)?)\b/i],
  ['llama', /\bllama[-\s]?(\d+(?:\.\d+)?)\b/i],
  ['grok', /\bgrok[-\s]?(\d+(?:\.\d+)?)\b/i],
  ['glm', /\bglm[-\s]?(\d+(?:\.\d+)?)\b/i],
  ['kimi', /\bkimi[-\s]?(k\d+(?:\.\d+)?|vl)\b/i],
];

const LAUNCH_SIGNAL =
  /(?:\b(?:introduc\w*|unveil\w*|launch\w*|release\w*|announc\w*|open.?source|open.?weights)\b|发布|推出|开源|上线|正式开放)/i;

/**
 * 跨语言核心实体指纹：用于识别中英文不同媒体报道的同一重磅模型发布事件。
 */
export function extractEntityKey(title: string): string | null {
  if (!LAUNCH_SIGNAL.test(title)) return null;
  for (const [family, regex] of ENTITY_PATTERNS) {
    const match = title.match(regex);
    if (match?.[1]) {
      return `${family}:${match[1].toLowerCase().replace(/\s+/g, '-')}`;
    }
  }
  return null;
}

const THREE_DAYS = 72 * 36e5;
const TWO_DAYS = 48 * 36e5;

export function ingestNews(state: StoreState, items: RawItem[], now = Date.now()): number {
  const existingIds = new Set(state.news.map((n) => n.id));
  let created = 0;

  for (const raw of items) {
    const item = makeNewsItem(raw, now);
    if (existingIds.has(item.id)) continue;

    const itemTime = Date.parse(item.publishedAt);
    const itemEntity = extractEntityKey(item.title);

    // 跨来源相似事件聚合：同语言标题 Jaccard >= 0.62 或 跨语言同实体发布事件（48h 内）
    const similar = state.news.find((n) => {
      const diff = Math.abs(Date.parse(n.publishedAt) - itemTime);
      if (diff < THREE_DAYS && titleSimilarity(n.title, item.title) >= 0.62) return true;
      if (itemEntity && diff < TWO_DAYS && extractEntityKey(n.title) === itemEntity) return true;
      return false;
    });
    if (similar) {
      if (similar.source !== item.source && !similar.alsoReportedBy.includes(item.source)) {
        similar.alsoReportedBy.push(item.source);
        similar.importance = clamp(similar.importance + 4);
        similar.heat = clamp(similar.heat + 3);
      }
      // 如果新条目是中文且原条目尚无中文标题，顺手补齐 titleZh
      if (!similar.titleZh && item.language === 'zh' && similar.language !== 'zh') {
        similar.titleZh = item.title;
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

/**
 * 综合动量分：让“今日/本周飙升 + 新近诞生高增速 + 近期活跃维护”的项目自然浮到前面，
 * 避免高总 Star 的老牌巨无霸长期霸榜导致每天内容一成不变。
 */
export function repoMomentumScore(repo: Repo, now = Date.now()): number {
  const dayGain = repo.growthDay != null && repo.growthDay > 0 ? Math.min(160, Math.log10(1 + repo.growthDay) * 36) : 0;
  const weekGain = repo.growthWeek != null && repo.growthWeek > 0 ? Math.min(100, Math.log10(1 + repo.growthWeek) * 22) : 0;

  const createdMs = Date.parse(repo.createdAt);
  const ageDays = Number.isNaN(createdMs) ? 365 : Math.max(1, (now - createdMs) / 86_400_000);
  let velocityBonus = 0;
  if (ageDays <= 90) {
    const starsPerDay = repo.stars / ageDays;
    velocityBonus = Math.min(48, Math.log10(1 + starsPerDay) * 20);
    if (ageDays <= 14) velocityBonus += 14;
    else if (ageDays <= 30) velocityBonus += 8;
  }

  const pushedMs = Date.parse(repo.pushedAt);
  const pushedDays = Number.isNaN(pushedMs) ? 90 : Math.max(0, (now - pushedMs) / 86_400_000);
  const freshness =
    pushedDays <= 2 ? 16 : pushedDays <= 7 ? 11 : pushedDays <= 14 ? 6 : pushedDays <= 30 ? 2 : -8;

  const starBaseline = Math.log10(1 + Math.max(0, repo.stars)) * 3.5;
  return dayGain + weekGain + velocityBonus + freshness + starBaseline;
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
    // 若历史快照尚无昨日基准，保留来自 GitHub Trending Daily 的当日真实增量
    if (existing.growthDay == null && repo.growthDay != null && repo.growthDay > 0) {
      existing.growthDay = repo.growthDay;
    }
    updated += 1;
  }

  // 价值分析：随最新 Star 与增量同步刷新结构化判断
  for (const repo of state.repos) {
    const bits: string[] = [];
    bits.push(`累计 ${repo.stars.toLocaleString('en-US')} Star、${repo.forks.toLocaleString('en-US')} Fork`);
    if (repo.growthDay != null && repo.growthDay > 0) {
      bits.push(`今日新增 ${repo.growthDay.toLocaleString('en-US')} Star`);
    } else if (repo.growthWeek != null && repo.growthWeek > 0) {
      bits.push(`近 7 天新增 ${repo.growthWeek.toLocaleString('en-US')} Star`);
    }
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

  // 均衡保留：前 160 个高动量/新锐项目 + 前 80 个高总 Star 生态基准项目，避免新秀被老项目挤出
  const now = Date.now();
  const byMomentum = state.repos.slice().sort((a, b) => repoMomentumScore(b, now) - repoMomentumScore(a, now));
  const byStars = state.repos.slice().sort((a, b) => b.stars - a.stars);
  const kept = new Map<string, Repo>();
  for (const r of byMomentum.slice(0, 160)) kept.set(r.id, r);
  for (const r of byStars) {
    if (kept.size >= 240) break;
    if (!kept.has(r.id)) kept.set(r.id, r);
  }
  state.repos = [...kept.values()].sort((a, b) => repoMomentumScore(b, now) - repoMomentumScore(a, now));
  return updated;
}
