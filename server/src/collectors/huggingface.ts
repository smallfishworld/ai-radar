import { fetchJSON } from './http';
import type { Collector, RawItem } from './types';
import { dateKey } from '../utils/text';

interface HfModel {
  id: string;
  likes: number;
  downloads: number;
  pipeline_tag: string | null;
  createdAt: string;
  tags?: string[];
}

export const huggingfaceCollector: Collector = {
  id: 'huggingface',
  name: 'Hugging Face Models',
  kind: 'api',
  intervalMinutes: 180,
  async run() {
    const url = 'https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=12';
    const models = await fetchJSON<HfModel[]>(url, { timeoutMs: 15000 });
    if (!Array.isArray(models) || models.length === 0) return { items: [] };

    const top = models.slice(0, 6);
    const lines = top.map((m, i) => `${i + 1}. ${m.id} · ♥ ${m.likes.toLocaleString('en-US')} · ${m.downloads.toLocaleString('en-US')} 次下载`);
    const day = dateKey();
    const item: RawItem = {
      title: `Hugging Face 趋势模型 · ${day}`,
      // 指向官方模型趋势榜，确保来源可核验
      url: 'https://huggingface.co/models?sort=trending',
      summary: `${day} Hugging Face 趋势榜前 ${top.length} 个模型：${lines.join('；')}`.slice(0, 600),
      publishedAt: new Date().toISOString(),
      source: 'Hugging Face',
      sourceType: 'api',
      suggestedCategory: 'oss',
      tags: ['开源模型', 'Hugging Face'],
      engagement: top.reduce((sum, m) => sum + Math.log10(m.downloads + 10) * 10, 0),
      engagementLabel: `${top[0]?.downloads.toLocaleString('en-US') ?? 0} downloads (Top1)`,
      language: 'en',
    };
    return { items: [item] };
  },
};
