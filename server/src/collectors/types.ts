import type { Category, PaperMeta, Repo } from '../types';

export interface RawItem {
  title: string;
  url: string;
  summary: string;
  publishedAt: string;
  source: string;
  sourceType: 'api' | 'rss' | 'atom' | 'curated';
  suggestedCategory?: Category;
  tags?: string[];
  /** 原始互动信号（HN points、HF downloads、Daily Papers upvotes 等），用于计算热度 */
  engagement?: number;
  engagementLabel?: string;
  language?: 'en' | 'zh' | 'other';
  paperMeta?: PaperMeta;
}

export interface CollectorResult {
  items?: RawItem[];
  repos?: Repo[];
  note?: string;
}

export interface Collector {
  id: string;
  name: string;
  kind: 'api' | 'rss' | 'atom';
  /** 独立调度间隔：不同来源访问频率限制不同 */
  intervalMinutes: number;
  run(): Promise<CollectorResult>;
}
