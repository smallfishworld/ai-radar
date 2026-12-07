import type { Digest, ModelInfo, NewsItem, Repo } from '../types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 生成 RSS 2.0 订阅源（public/feed.xml），供 RSS 阅读器直接订阅每日高分信号。
 */
export function buildRssFeed(
  items: NewsItem[],
  siteUrl: string,
  updatedAt: string,
): string {
  const top = items
    .slice()
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 40);

  const entries = top
    .map((item) => {
      const title = item.titleZh ? `${item.titleZh} | ${item.title}` : item.title;
      const descParts = [
        item.summary,
        item.impact ? `影响分析：${item.impact}` : '',
        item.advice ? `开发者建议：${item.advice}` : '',
        `来源：${item.source} · 重要度：${item.importance}/100`,
      ].filter(Boolean);
      const pubDate = Number.isFinite(Date.parse(item.publishedAt))
        ? new Date(item.publishedAt).toUTCString()
        : new Date(updatedAt).toUTCString();
      return [
        '    <item>',
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(item.url)}</link>`,
        `      <guid isPermaLink="false">${escapeXml(item.id)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(item.category)}</category>`,
        `      <description>${escapeXml(descParts.join('\n\n'))}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>AI Radar · AI 情报雷达</title>',
    `    <link>${escapeXml(siteUrl)}</link>`,
    `    <atom:link href="${escapeXml(siteUrl)}feed.xml" rel="self" type="application/rss+xml" />`,
    '    <description>Less Noise. More Signal. 自动采集、去重与分析的全球 AI 行业情报。</description>',
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${escapeXml(new Date(updatedAt).toUTCString())}</lastBuildDate>`,
    entries,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

/**
 * 生成 llms.txt（面向 AI Agent / MCP / Coding Assistant 的结构化情报索引）。
 */
export function buildLlmsTxt(input: {
  siteUrl: string;
  updatedAt: string;
  digest: Digest;
  picks: NewsItem[];
  repos: Repo[];
  models: ModelInfo[];
}): string {
  const { siteUrl, updatedAt, digest, picks, repos, models } = input;
  const lines: string[] = [
    '# AI Radar · AI 情报雷达',
    '',
    '> Less Noise. More Signal. Automated global AI industry intelligence radar.',
    '',
    `- Site: ${siteUrl}`,
    `- Updated: ${updatedAt}`,
    `- JSON Feed: ${siteUrl}data/latest.json`,
    `- RSS Feed: ${siteUrl}feed.xml`,
    `- History Index: ${siteUrl}data/history-index.json`,
    '',
    `## Daily Insight (${digest.date})`,
    '',
    digest.insight,
    ...(digest.insightEn ? ['', digest.insightEn] : []),
    '',
    '## Top Signals',
    '',
    ...picks.slice(0, 10).map((item, idx) => {
      const title = item.titleZh ? `${item.titleZh} (${item.title})` : item.title;
      return `${idx + 1}. [${title}](${item.url}) — ${item.source} · score ${item.importance}/100`;
    }),
    '',
    '## Trending Open Source Repositories',
    '',
    ...repos.slice(0, 8).map((r) => {
      const growth = r.growthWeek != null ? ` (+${r.growthWeek}/7d)` : '';
      return `- [${r.fullName}](${r.url}) — ${r.stars} stars${growth}: ${r.description}`;
    }),
    '',
    '## Recent Models',
    '',
    ...models.slice(0, 10).map((m) => {
      const ctx = m.contextWindow ? `${Math.round(m.contextWindow / 1000)}K ctx` : 'unknown ctx';
      return `- ${m.name} (${m.vendor}) — ${m.releaseDate ?? 'unknown'} · ${ctx} · ${m.url}`;
    }),
    '',
  ];
  return lines.join('\n');
}
