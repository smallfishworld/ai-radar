export interface NewsItem {
  id: string;
  title: string;
  titleZh: string | null;
  summary: string;
  url: string;
  source: string;
  sourceType: string;
  publishedAt: string;
  collectedAt: string;
  category: string;
  tags: string[];
  importance: number;
  heat: number;
  impact: string | null;
  outlook: string | null;
  advice: string | null;
  analysisMode: 'ai' | 'heuristic';
  analysisConfidence: number;
  alsoReportedBy: string[];
  credibility: number;
  language: string;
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

export interface ModelInfo {
  id: string;
  name: string;
  vendor: string;
  type: string;
  releaseDate: string | null;
  contextWindow: number | null;
  priceInputPerMTok: number | null;
  priceOutputPerMTok: number | null;
  openSource: boolean | null;
  capabilities: string[];
  url: string;
  verified: boolean;
  note: string | null;
}

export interface ToolInfo {
  id: string;
  name: string;
  category: string;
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
  kind: string;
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
  mode: 'ai' | 'heuristic';
}

export interface WeeklyReport {
  weekKey: string;
  title: string;
  summary: string;
  bullets: string[];
  topTags: { tag: string; count: number }[];
  coverageNote: string;
  generatedAt: string;
  mode: 'ai' | 'heuristic';
}

export interface TrendPoint {
  date: string;
  count: number;
  importance: number;
}

export interface Trends {
  days: number;
  byDay: TrendPoint[];
  byCategory: { key: string; label: string; count: number }[];
  tags: { tag: string; count: number }[];
  sources: { source: string; count: number }[];
  shift: { key: string; label: string; recent: number; earlier: number; delta: number }[];
  emerging: { tag: string; count: number }[];
  repos: { name: string; growth: number; stars: number }[];
  vendors: { vendor: string; count: number }[];
  coverage: { items: number; sources: number; from: string | null; to: string };
  growthAvailable: boolean;
}

export interface Overview {
  date: string;
  headline: NewsItem | null;
  picks: NewsItem[];
  digest: Digest;
  recentNews: NewsItem[];
  repos: Repo[];
  repoGrowthAvailable: boolean;
  models: ModelInfo[];
  trends: Trends;
  report: WeeklyReport;
  stats: {
    total: number;
    last24h: number;
    sourcesTotal: number;
    sourcesOk: number;
    repos: number;
    models: number;
    tools: number;
    aiEnabled: boolean;
    analysisMode: 'ai' | 'aggregate';
  };
  sourceHealth: SourceHealth[];
  updatedAt: string | null;
  lastRunAt: string | null;
  lastRunStatus: string;
  seedGeneratedAt: string | null;
  schedule: {
    mode: 'daily';
    hour: number;
    timezone: string;
    nextRunAt: string;
    lastRunAt: string | null;
    status: 'idle' | 'running';
    reason: string;
  };
}
