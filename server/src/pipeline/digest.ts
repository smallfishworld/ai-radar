import type { Digest, NewsItem, StoreState, WeeklyReport } from '../types';
import { CATEGORY_ZH } from './classify';
import { beijingDay, dateKey, hoursSince, isoNow, weekKey } from '../utils/text';

function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const k = key(item);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function topEntries(record: Record<string, number>, n: number): [string, number][] {
  return Object.entries(record)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}

type DigestCalendar = 'utc' | 'beijing';

export function selectDailyItems(
  state: StoreState,
  date: string,
  now = Date.now(),
  calendar: DigestCalendar = 'utc',
): NewsItem[] {
  const dayKey = calendar === 'beijing' ? beijingDay : dateKey;
  const isToday = date === dayKey(new Date(now));
  const offset = calendar === 'beijing' ? '+08:00' : 'Z';
  const start = Date.parse(`${date}T00:00:00.000${offset}`);
  const end = start + 864e5;
  let pool = state.news.filter((item) => {
    const t = Date.parse(item.publishedAt);
    if (Number.isNaN(t)) return false;
    return isToday ? hoursSince(item.publishedAt, now) <= 30 : t >= start && t < end;
  });
  if (pool.length < 5 && isToday) {
    pool = state.news.filter((item) => hoursSince(item.publishedAt, now) <= 72);
  }
  return pool;
}

export function buildDigest(
  state: StoreState,
  date: string,
  now = Date.now(),
  calendar: DigestCalendar = 'utc',
): Digest {
  const pool = selectDailyItems(state, date, now, calendar);
  const rankScore = (item: NewsItem) =>
    item.importance * 0.6 + item.heat * 0.4 + (item.analysisMode === 'ai' ? 14 : 0);
  const sorted = pool.slice().sort((a, b) => rankScore(b) - rankScore(a));

  // 单源配额控制：每日精选前 10 条中，同一来源最多占 3 条，防止高频源刷屏
  const ranked: NewsItem[] = [];
  const sourceCounts = new Map<string, number>();
  for (const item of sorted) {
    const count = sourceCounts.get(item.source) ?? 0;
    if (count >= 3 && sorted.length > 12) continue;
    sourceCounts.set(item.source, count + 1);
    ranked.push(item);
    if (ranked.length >= 10) break;
  }

  const categories = countBy(pool, (i) => i.category);
  const tags = countBy(
    pool.flatMap((i) => i.tags),
    (t) => t,
  );
  const sources = new Set(pool.map((i) => i.source));
  const topCats = topEntries(categories, 3)
    .map(([cat, n]) => `${CATEGORY_ZH[cat as keyof typeof CATEGORY_ZH] ?? cat}（${n} 条）`)
    .join('、');
  const topTags = topEntries(tags, 5).map(([tag]) => tag).join('、');

  const basis = ranked.slice(0, 10).map((item) => ({
    id: item.id,
    title: item.titleZh ?? item.title,
    url: item.url,
    source: item.source,
  }));

  const insight = pool.length
    ? `本期覆盖 ${pool.length} 条信号、${sources.size} 个来源，主要分布在${topCats}。高频技术标签：${topTags || '暂无'}。头条聚焦「${basis[0]?.title ?? ''}」[1]。`
    : '当前时间窗口内暂无已采集信号。数据源仍在持续拉取，稍后再试。';

  const insightEn = pool.length
    ? `Covered ${pool.length} signals from ${sources.size} sources. Top tags: ${topTags || 'N/A'}. Lead story: "${ranked[0]?.title ?? ''}" [1].`
    : 'No collected signals in the current time window yet.';

  return {
    date,
    itemIds: ranked.map((i) => i.id),
    headlineId: ranked[0]?.id ?? null,
    insight,
    insightEn,
    basis,
    coverage: {
      itemCount: pool.length,
      sourceCount: sources.size,
      categories,
      rangeHours: 30,
    },
    generatedAt: new Date(now).toISOString(),
    mode: 'heuristic',
    origin: 'heuristic',
  };
}

export function buildWeeklyReport(state: StoreState, key = weekKey(), now = Date.now()): WeeklyReport {
  const pool = state.news.filter((item) => hoursSince(item.publishedAt, now) <= 7 * 24);
  const categories = countBy(pool, (i) => i.category);
  const tags = countBy(
    pool.flatMap((i) => i.tags),
    (t) => t,
  );
  const sources = new Set(pool.map((i) => i.source));
  const topCats = topEntries(categories, 4);
  const topTags = topEntries(tags, 8);

  const fastest = state.repos
    .filter((r) => r.growthWeek != null)
    .sort((a, b) => (b.growthWeek ?? 0) - (a.growthWeek ?? 0))
    .slice(0, 3);

  const bullets: string[] = [];
  if (topCats.length) {
    bullets.push(
      `本周情报主要集中在 ${topCats
        .map(([c, n]) => `${CATEGORY_ZH[c as keyof typeof CATEGORY_ZH] ?? c}（${n} 条）`)
        .join('、')}。`,
    );
  }
  if (topTags.length) {
    bullets.push(`技术标签热度榜：${topTags.slice(0, 5).map(([t, n]) => `${t}（${n}）`).join('、')}。`);
  }
  if (fastest.length) {
    bullets.push(
      `GitHub 增长最快：${fastest
        .map((r) => `${r.fullName}（+${r.growthWeek?.toLocaleString('en-US')} Star）`)
        .join('、')}。`,
    );
  }
  const topImportance = pool.slice().sort((a, b) => b.importance - a.importance)[0];
  if (topImportance) {
    bullets.push(`本周最高重要度信号：${topImportance.title}（${topImportance.source}）。`);
  }
  if (state.repos.every((r) => r.growthWeek == null)) {
    bullets.push('GitHub 增长趋势：历史快照不足 7 天，暂不展示增长结论，避免虚构数据。');
  }

  const basisItems = pool
    .slice()
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 12);
  const basis = basisItems.map((item) => ({
    id: item.id,
    title: item.titleZh ?? item.title,
    url: item.url,
    source: item.source,
  }));

  return {
    weekKey: key,
    title: `${key} AI 行业周观察`,
    summary: pool.length
      ? `本周累计采集 ${pool.length} 条信号，覆盖 ${sources.size} 个来源。核心关注围绕「${basis[0]?.title ?? ''}」[1] 等事件展开。`
      : '本周暂无已采集数据。',
    summaryEn: pool.length
      ? `Collected ${pool.length} signals from ${sources.size} sources this week, led by "${basisItems[0]?.title ?? ''}" [1].`
      : 'No signals collected this week yet.',
    bullets,
    basis,
    topTags: topTags.map(([tag, count]) => ({ tag, count })),
    coverageNote: `数据覆盖：${pool.length} 条情报 / ${sources.size} 个来源 / 近 7 天（截至 ${new Date(now).toISOString().slice(0, 16).replace('T', ' ')} UTC）`,
    generatedAt: isoNow(),
    mode: 'heuristic',
    origin: 'heuristic',
  };
}
