import { fetchJSON } from './http';
import type { Collector, RawItem } from './types';
import { truncate } from '../utils/text';

interface HnHit {
  objectID: string;
  title: string | null;
  url: string | null;
  points: number | null;
  num_comments: number | null;
  created_at: string;
  story_text?: string | null;
}

interface HnResponse {
  hits: HnHit[];
}

const QUERIES = ['AI', 'LLM', 'agent', 'MCP', 'GPT', 'Claude'];

/** Show HN：开发者自荐的 AI 工具与产品，是发现新工具最直接的信号源。 */
export const showHnCollector: Collector = {
  id: 'show-hn',
  name: 'Show HN',
  kind: 'api',
  intervalMinutes: 30,
  async run() {
    const items: RawItem[] = [];
    const seen = new Set<string>();

    for (const query of QUERIES) {
      const url =
        'https://hn.algolia.com/api/v1/search_by_date?query=' +
        encodeURIComponent(query) +
        '&tags=show_hn&hitsPerPage=15';
      const data = await fetchJSON<HnResponse>(url, { timeoutMs: 12000 });
      for (const hit of data.hits ?? []) {
        if (!hit.title || seen.has(hit.objectID)) continue;
        seen.add(hit.objectID);
        const link = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
        items.push({
          title: hit.title.replace(/^Show HN:\s*/i, ''),
          url: link,
          summary: truncate(hit.story_text ?? `${hit.title}（Show HN 项目，讨论见 Hacker News）`, 400),
          publishedAt: hit.created_at,
          source: 'Show HN',
          sourceType: 'api',
          suggestedCategory: 'app',
          engagement: (hit.points ?? 0) + (hit.num_comments ?? 0) * 2,
          engagementLabel: `${hit.points ?? 0} points`,
          language: 'en',
          tags: ['Show HN', 'AI 工具'],
        });
      }
    }
    return { items };
  },
};