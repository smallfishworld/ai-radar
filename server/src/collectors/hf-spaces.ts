import { HF_SPACES_LIMIT } from '../config';
import { fetchJSON } from './http';
import type { Collector, RawItem } from './types';

interface HfSpace {
  id: string;
  likes?: number;
  trendingScore?: number;
  sdk?: string | null;
  tags?: string[] | null;
  lastModified?: string;
  createdAt?: string;
}

/** Hugging Face Spaces 趋势榜：可直接在浏览器里试用的 AI 应用与工具。 */
export const hfSpacesCollector: Collector = {
  id: 'hf-spaces',
  name: 'Hugging Face Spaces',
  kind: 'api',
  intervalMinutes: 180,
  async run() {
    const url = `https://huggingface.co/api/spaces?sort=trendingScore&direction=-1&limit=${HF_SPACES_LIMIT}`;
    const spaces = await fetchJSON<HfSpace[]>(url, { timeoutMs: 15000 });
    if (!Array.isArray(spaces) || spaces.length === 0) return { items: [] };

    const items: RawItem[] = spaces
      .filter((space) => typeof space?.id === 'string' && space.id.includes('/'))
      .slice(0, 8)
      .map((space) => {
        const name = space.id.split('/').pop() ?? space.id;
        const sdk = space.sdk ? `${space.sdk} ` : '';
        const likes = space.likes ?? 0;
        const updated = space.lastModified ?? space.createdAt ?? new Date().toISOString();
        return {
          title: `Spaces 趋势应用：${name}`,
          url: `https://huggingface.co/spaces/${space.id}`,
          summary: `${space.id} 是 Hugging Face Spaces 趋势榜上的 ${sdk}应用，当前 ${likes.toLocaleString('en-US')} 个赞，可直接在浏览器中试用。`,
          publishedAt: updated,
          source: 'Hugging Face Spaces',
          sourceType: 'api',
          suggestedCategory: 'app',
          tags: ['Hugging Face Spaces', 'AI 工具', ...(sdk ? [sdk.trim()] : [])],
          engagement: likes,
          engagementLabel: `${likes} likes`,
          language: 'en',
        };
      });
    return { items };
  },
};