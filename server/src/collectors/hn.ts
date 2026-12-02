import { HN_QUERIES } from '../config';
import { fetchJSON } from './http';
import type { Collector, RawItem } from './types';
import { truncate } from '../utils/text';

interface HnHit {
  objectID: string;
  title: string | null;
  url: string | null;
  story_url?: string | null;
  points: number | null;
  num_comments: number | null;
  created_at: string;
  author: string | null;
  story_text?: string | null;
  _tags?: string[];
}

interface HnResponse {
  hits: HnHit[];
}

export const hnCollector: Collector = {
  id: 'hacker-news',
  name: 'Hacker News',
  kind: 'api',
  intervalMinutes: 15,
  async run() {
    const items: RawItem[] = [];
    const seen = new Set<string>();

    for (const query of HN_QUERIES) {
      const url =
        'https://hn.algolia.com/api/v1/search_by_date?query=' +
        encodeURIComponent(query) +
        '&tags=story&hitsPerPage=20&numericFilters=points%3E20';
      const data = await fetchJSON<HnResponse>(url, { timeoutMs: 12000 });
      for (const hit of data.hits ?? []) {
        // 没有外链的纯讨论贴信息量低，跳过，避免污染情报流
        if (!hit.title || !hit.url || seen.has(hit.objectID)) continue;
        seen.add(hit.objectID);
        items.push({
          title: hit.title,
          url: hit.url,
          summary: truncate(hit.story_text ?? hit.title, 400),
          publishedAt: hit.created_at,
          source: 'Hacker News',
          sourceType: 'api',
          engagement: (hit.points ?? 0) + (hit.num_comments ?? 0) * 2,
          engagementLabel: `${hit.points ?? 0} points · ${hit.num_comments ?? 0} comments`,
          language: 'en',
          tags: ['Hacker News'],
        });
      }
    }
    return { items };
  },
};
