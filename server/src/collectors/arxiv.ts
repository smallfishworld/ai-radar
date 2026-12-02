import { fetchText } from './http';
import type { Collector, RawItem } from './types';
import { decodeEntities, sanitizeUntrusted } from '../utils/text';

function pick(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m?.[1] ?? '';
}

export const arxivCollector: Collector = {
  id: 'arxiv',
  name: 'arXiv',
  kind: 'atom',
  intervalMinutes: 120,
  async run() {
    const url =
      'https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.LG' +
      '&sortBy=submittedDate&sortOrder=descending&max_results=25';
    const xml = await fetchText(url, { timeoutMs: 25000, accept: 'application/atom+xml' });
    const items: RawItem[] = [];
    for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const block = match[1];
      const title = sanitizeUntrusted(decodeEntities(pick(block, 'title')), 300).replace(/\s+/g, ' ').trim();
      const rawId = decodeEntities(pick(block, 'id')).trim();
      const summary = sanitizeUntrusted(decodeEntities(pick(block, 'summary')), 800);
      const published = pick(block, 'published').trim() || pick(block, 'updated').trim();
      if (!title || !rawId) continue;
      const arxivId = rawId.split('/abs/').pop() ?? rawId;
      items.push({
        title,
        url: rawId.replace('http://', 'https://'),
        summary,
        publishedAt: published || new Date().toISOString(),
        source: 'arXiv',
        sourceType: 'atom',
        suggestedCategory: 'research',
        tags: ['论文', arxivId.split('v')[0]],
        language: 'en',
      });
    }
    return { items };
  },
};
