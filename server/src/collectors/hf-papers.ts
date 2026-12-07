import { fetchJSON } from './http';
import type { Collector, RawItem } from './types';
import { isoNow, truncate } from '../utils/text';

interface HfDailyPaperEntry {
  title?: string;
  publishedAt?: string;
  summary?: string;
  paper?: {
    id?: string;
    title?: string;
    summary?: string;
    publishedAt?: string;
    upvotes?: number;
    githubRepo?: string;
    ai_keywords?: string[];
  };
}

/**
 * Hugging Face Daily Papers 采集器：
 * 相比纯 arXiv RSS，天然携带社区点赞数（upvotes）与关联 GitHub 仓库链接，信噪比显著更高。
 */
export const hfPapersCollector: Collector = {
  id: 'hf-daily-papers',
  name: 'Hugging Face Daily Papers',
  kind: 'api',
  intervalMinutes: 60,
  async run() {
    const data = await fetchJSON<HfDailyPaperEntry[]>('https://huggingface.co/api/daily_papers?limit=20', {
      timeoutMs: 15000,
    });

    const items: RawItem[] = [];
    for (const entry of data ?? []) {
      const paper = entry.paper ?? {};
      const arxivId = paper.id;
      const title = (paper.title || entry.title || '').replace(/\s+/g, ' ').trim();
      if (!title || !arxivId) continue;

      const summary = truncate((paper.summary || entry.summary || title).replace(/\s+/g, ' ').trim(), 420);
      const upvotes = typeof paper.upvotes === 'number' ? paper.upvotes : 0;
      const repoUrl = typeof paper.githubRepo === 'string' && paper.githubRepo.startsWith('http') ? paper.githubRepo : null;
      const tags = ['Daily Papers', ...(paper.ai_keywords ?? []).slice(0, 3)];
      if (repoUrl) tags.push('Open Source');

      items.push({
        title,
        url: `https://huggingface.co/papers/${arxivId}`,
        summary,
        publishedAt: paper.publishedAt || entry.publishedAt || isoNow(),
        source: 'Hugging Face Daily Papers',
        sourceType: 'api',
        suggestedCategory: 'research',
        tags,
        engagement: Math.max(10, upvotes * 12),
        engagementLabel: `${upvotes} upvotes`,
        language: 'en',
        paperMeta: {
          arxivId,
          upvotes,
          repoUrl,
        },
      });
    }

    return { items };
  },
};
