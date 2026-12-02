import { clamp, hoursSince } from '../utils/text';

export function freshnessScore(publishedAt: string, now = Date.now()): number {
  const hours = hoursSince(publishedAt, now);
  // 24 小时内保持高分，3 天后基本归零
  return clamp(100 - hours * 1.35);
}

export function engagementScore(engagement: number | undefined): number {
  if (!engagement || engagement <= 0) return 35;
  return clamp(Math.log10(1 + engagement) * 26);
}

export function scoreItem(input: {
  credibility: number;
  publishedAt: string;
  signal: number;
  engagement?: number;
  now?: number;
}): { importance: number; heat: number; freshness: number; engagement: number } {
  const freshness = freshnessScore(input.publishedAt, input.now);
  const engagement = engagementScore(input.engagement);
  const importance = clamp(
    Math.round(input.credibility * 0.3 + freshness * 0.25 + input.signal * 0.25 + engagement * 0.2),
  );
  const heat = clamp(Math.round(engagement * 0.62 + freshness * 0.38));
  return { importance, heat, freshness, engagement };
}

export function activityLabel(activity: string): string {
  switch (activity) {
    case 'very-active':
      return '高频更新';
    case 'active':
      return '活跃';
    case 'moderate':
      return '正常维护';
    case 'quiet':
      return '低频更新';
    default:
      return '未知';
  }
}
