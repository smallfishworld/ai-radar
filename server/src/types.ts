export type Category =
  | 'llm'
  | 'agent'
  | 'coding'
  | 'mcp'
  | 'oss'
  | 'multimodal'
  | 'app'
  | 'chip'
  | 'research'
  | 'business'
  | 'policy';

export const CATEGORY_IDS: Category[] = [
  'llm',
  'agent',
  'coding',
  'mcp',
  'oss',
  'multimodal',
  'app',
  'chip',
  'research',
  'business',
  'policy',
];

export type AnalysisMode = 'ai' | 'heuristic';

export interface NewsItem {
  id: string;
  title: string;
  titleZh: string | null;
  summary: string;
  url: string;
  source: string;
  sourceType: 'api' | 'rss' | 'atom' | 'curated';
  publishedAt: string;
  collectedAt: string;
  category: Category;
  tags: string[];
  importance: number;
  heat: number;
  impact: string | null;
  outlook: string | null;
  advice: string | null;
  analysisMode: AnalysisMode;
  analysisConfidence: number;
  /** 同一事件被多个来源报道时聚合的附加来源 */
  alsoReportedBy: string[];
  /** 可信度 0-100，来自来源白名单 */
  credibility: number;
  language: 'en' | 'zh' | 'other';
}

export interface RepoSnapshot {
  date: string;
  stars: number;
  forks: number;
}

export interface Repo {
  id: string;
  fullName: string;
  name: string;
  description: string;
  url: string;
  stars: number;
  forks: number;
  language: string | null;
  license: string | null;
  topics: string[];
  createdAt: string;
  pushedAt: string;
  activity: 'very-active' | 'active' | 'moderate' | 'quiet' | 'unknown';
  valueAnalysis: string | null;
  snapshots: RepoSnapshot[];
  growthDay: number | null;
  growthWeek: number | null;
  discoveredAt: string;
}

export type ModelType = 'llm' | 'vlm' | 'audio' | 'embedding' | 'code' | 'agent' | 'other';

export interface ModelInfo {
  id: string;
  name: string;
  vendor: string;
  type: ModelType;
  releaseDate: string | null;
  contextWindow: number | null;
  priceInputPerMTok: number | null;
  priceOutputPerMTok: number | null;
  openSource: boolean | null;
  capabilities: string[];
  url: string;
  /** 参数与价格是否来自官方可核验来源 */
  verified: boolean;
  note: string | null;
}

export type ToolCategory =
  | 'coding-agent'
  | 'general-agent'
  | 'mcp-server'
  | 'agent-skills'
  | 'ai-ide'
  | 'ai-cli'
  | 'workflow'
  | 'automation'
  | 'local-llm'
  | 'framework';

export interface ToolInfo {
  id: string;
  name: string;
  category: ToolCategory;
  description: string;
  url: string;
  openSource: boolean | null;
  deployment: 'cloud' | 'local' | 'hybrid' | null;
  useCases: string[];
  tags: string[];
  maintainer: string | null;
}

export interface SourceHealth {
  id: string;
  name: string;
  kind: 'api' | 'rss' | 'atom' | 'curated';
  status: 'ok' | 'degraded' | 'error' | 'idle';
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  itemsLastRun: number;
  totalItems: number;
  latencyMs: number | null;
  consecutiveFailures: number;
}

export interface Digest {
  date: string;
  itemIds: string[];
  headlineId: string | null;
  insight: string;
  coverage: {
    itemCount: number;
    sourceCount: number;
    categories: Record<string, number>;
    rangeHours: number;
  };
  generatedAt: string;
  mode: AnalysisMode;
}

export interface WeeklyReport {
  weekKey: string;
  title: string;
  summary: string;
  bullets: string[];
  topTags: { tag: string; count: number }[];
  coverageNote: string;
  generatedAt: string;
  mode: AnalysisMode;
}

export interface RunLog {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  status: 'running' | 'ok' | 'partial' | 'failed';
  sources: { id: string; ok: boolean; items: number; error: string | null; latencyMs: number }[];
  newItems: number;
  aiCalls: number;
}

export interface StoreState {
  schema: number;
  meta: {
    createdAt: string;
    updatedAt: string | null;
    lastRunAt: string | null;
    lastRunStatus: 'idle' | 'running' | 'ok' | 'partial' | 'failed';
    seedGeneratedAt: string | null;
    aiEnabled: boolean;
    aiModel: string | null;
  };
  news: NewsItem[];
  repos: Repo[];
  models: ModelInfo[];
  tools: ToolInfo[];
  digests: Record<string, Digest>;
  reports: Record<string, WeeklyReport>;
  sources: Record<string, SourceHealth>;
  runs: RunLog[];
  aiCache: Record<string, { at: string; value: unknown }>;
}
