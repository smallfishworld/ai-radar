import { RSS_FEEDS } from '../config';
import { fetchText } from './http';
import { parseFeed } from './rss';
import type { Collector, RawItem } from './types';

interface FeedConfig {
  id: string;
  name: string;
  url: string;
  category: RawItem['suggestedCategory'];
  homepage: string;
  keywords?: string[];
}

export const feedCollectors: Collector[] = (RSS_FEEDS as FeedConfig[]).map((feed) => ({
  id: `rss-${feed.id}`,
  name: feed.name,
  kind: 'rss' as const,
  intervalMinutes: 30,
  async run() {
    const xml = await fetchText(feed.url, {
      timeoutMs: 20000,
      accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.8',
    });
    const entries = parseFeed(xml);

    // 综合类来源（如 Product Hunt）按 AI 关键词过滤，避免无关产品进入情报流
    const filtered = feed.keywords
      ? entries.filter((entry) => {
          const text = `${entry.title} ${entry.summary}`.toLowerCase();
          return feed.keywords!.some((kw) => text.includes(kw));
        })
      : entries;

    const items: RawItem[] = filtered.slice(0, 15).map((entry) => ({
      title: entry.title,
      url: entry.link,
      summary: entry.summary,
      publishedAt: entry.publishedAt,
      source: feed.name,
      sourceType: xml.includes('<feed') ? 'atom' : 'rss',
      suggestedCategory: feed.category,
      tags: feed.keywords ? ['AI 工具'] : [],
      language: /[\u4e00-\u9fff]/.test(entry.title) ? 'zh' : 'en',
    }));
    return { items };
  },
}));