import os from 'node:os';
import path from 'node:path';

function bool(value: string | undefined, fallback = false): boolean {
  if (value == null || value.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const explicitApiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '';
const githubToken = process.env.GITHUB_TOKEN || '';
const githubModelsEnabled = bool(process.env.GITHUB_MODELS_ENABLED, true);
const useGithubModels = !explicitApiKey && Boolean(githubToken) && githubModelsEnabled;

const apiKey = explicitApiKey || (useGithubModels ? githubToken : '');
const baseUrl = (
  process.env.AI_API_BASE_URL ||
  process.env.AI_BASE_URL ||
  process.env.OPENAI_BASE_URL ||
  (useGithubModels ? 'https://models.github.ai/inference' : 'https://api.openai.com/v1')
).replace(/\/+$/, '');
const analysisModeRaw = (process.env.AI_ANALYSIS_MODE || '').toLowerCase();
const analysisMode: 'api' | 'task' | 'aggregate' =
  analysisModeRaw === 'api'
    ? 'api'
    : analysisModeRaw === 'task'
      ? 'task'
      : apiKey
        ? 'api'
        : 'task';

export const config = {
  port: num(process.env.PORT, 8000),
  host: '0.0.0.0',
  dataDir: path.join(process.env.TMPDIR || os.tmpdir() || '/tmp', 'ai-radar'),
  staticDataDir: process.env.RADAR_DATA_DIR || 'public/data',
  siteUrl: (process.env.SITE_URL || 'https://smallfishworld.github.io/ai-radar/').replace(/\/?$/, '/'),
  collect: {
    /** 每天自动采集的小时（Asia/Shanghai，0-23） */
    hour: Math.min(23, Math.max(0, num(process.env.DAILY_COLLECT_HOUR, 8))),
    /** 调度器轮询间隔：实例被唤醒后可在这段时间内补跑当天任务 */
    pollMinutes: num(process.env.SCHEDULER_POLL_MINUTES, 10),
    timezone: 'Asia/Shanghai',
    utcOffsetHours: 8,
  },
  githubToken,
  maxNews: num(process.env.MAX_NEWS_ITEMS, 3000),
  ai: {
    mode: analysisMode,
    usingGithubModels: useGithubModels,
    enabled: bool(process.env.AI_ENABLED, Boolean(apiKey) && (analysisMode === 'api' || useGithubModels)),
    verify: bool(process.env.AI_VERIFY, false),
    apiKey,
    baseUrl,
    model: process.env.AI_MODEL || (useGithubModels ? 'openai/gpt-4.1-mini' : 'gpt-4.1-mini'),
    fallbackModels: (
      process.env.AI_FALLBACK_MODELS ||
      process.env.AI_FALLBACK_MODEL ||
      (useGithubModels ? 'openai/gpt-4o-mini' : '')
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    tokenField: (process.env.AI_TOKEN_FIELD === 'max_completion_tokens' ? 'max_completion_tokens' : 'max_tokens') as
      | 'max_tokens'
      | 'max_completion_tokens',
    reasoningEffort: process.env.AI_REASONING_EFFORT || '',
    maxTokens: Math.min(4000, num(process.env.AI_MAX_TOKENS, 1400)),
    requestLimit: Math.min(100, num(process.env.AI_REQUEST_LIMIT, 18)),
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 30000),
    maxConcurrency: Math.min(8, num(process.env.AI_MAX_CONCURRENCY || process.env.AI_CONCURRENCY, 3)),
    tokenBudgetPerRun: num(process.env.AI_TOKEN_BUDGET, 160000),
    temperature: 0.2,
  },
  notify: {
    minImportance: num(process.env.NOTIFY_MIN_IMPORTANCE, 75),
    maxItems: Math.min(10, num(process.env.NOTIFY_MAX_ITEMS, 5)),
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
    telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
    feishuWebhook: process.env.FEISHU_WEBHOOK_URL || '',
    dingtalkWebhook: process.env.DINGTALK_WEBHOOK_URL || '',
    slackWebhook: process.env.SLACK_WEBHOOK_URL || '',
    genericWebhook: process.env.RADAR_WEBHOOK_URL || '',
  },
  catalogSync: {
    enabled: bool(process.env.CATALOG_SYNC_ENABLED, true),
  },
  userAgent: 'ai-radar/1.0 (+https://github.com/smallfishworld/ai-radar)',
};

export const SOURCE_CREDIBILITY: Record<string, number> = {
  'OpenAI Blog': 96,
  Anthropic: 96,
  'Google DeepMind': 95,
  'Hugging Face': 84,
  'Hugging Face Models': 82,
  'GitHub Trending': 86,
  'GitHub Releases': 88,
  'Hacker News': 72,
  arXiv: 80,
  'TechCrunch AI': 70,
  'The Verge AI': 72,
  'MIT Technology Review': 78,
  'VentureBeat AI': 68,
  'Simon Willison': 74,
  'GitHub Blog': 80,
  'AI Radar 编译': 80,
  'Google AI Blog': 94,
  'Microsoft AI': 90,
  'AWS Machine Learning': 88,
  'Meta AI': 92,
  'NVIDIA Blog': 88,
  'The Decoder': 74,
  'Ars Technica': 76,
  'Latent Space': 72,
  'Import AI': 76,
  'Ben\'s Bites': 70,
  'TLDR AI': 68,
  '机器之心': 76,
  '量子位': 72,
  'Product Hunt': 66,
  'Show HN': 74,
  'Hugging Face Spaces': 82,
  'Hugging Face Daily Papers': 86,
  'Cloudflare AI': 86,
};

export function credibilityOf(source: string): number {
  return SOURCE_CREDIBILITY[source] ?? 60;
}

/** 可扩展 RSS / Atom 数据源注册表。新增来源只需在此追加一项。 */
export const RSS_FEEDS = [
  { id: 'openai-blog', name: 'OpenAI Blog', url: 'https://openai.com/news/rss.xml', category: 'llm' as const, homepage: 'https://openai.com/news/' },
  { id: 'deepmind-blog', name: 'Google DeepMind', url: 'https://deepmind.google/blog/rss.xml', category: 'llm' as const, homepage: 'https://deepmind.google/discover/blog/' },
  { id: 'huggingface-blog', name: 'Hugging Face', url: 'https://huggingface.co/blog/feed.xml', category: 'oss' as const, homepage: 'https://huggingface.co/blog' },
  { id: 'techcrunch-ai', name: 'TechCrunch AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', category: 'business' as const, homepage: 'https://techcrunch.com/category/artificial-intelligence/' },
  { id: 'verge-ai', name: 'The Verge AI', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', category: 'app' as const, homepage: 'https://www.theverge.com/ai-artificial-intelligence' },
  { id: 'mit-tr-ai', name: 'MIT Technology Review', url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed/', category: 'research' as const, homepage: 'https://www.technologyreview.com/topic/artificial-intelligence/' },
  { id: 'simonw', name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/', category: 'coding' as const, homepage: 'https://simonwillison.net/' },
  { id: 'github-blog-ai', name: 'GitHub Blog', url: 'https://github.blog/ai-and-ml/feed/', category: 'coding' as const, homepage: 'https://github.blog/ai-and-ml/' },
  { id: 'github-changelog', name: 'GitHub Changelog', url: 'https://blog.github.com/changelog/feed/', category: 'coding' as const, homepage: 'https://github.blog/changelog/', keywords: ['copilot', 'ai', 'agent', 'model', 'mcp'] },
  // 厂商官方 Blog
  { id: 'google-ai', name: 'Google AI Blog', url: 'https://blog.google/technology/ai/rss/', category: 'llm' as const, homepage: 'https://blog.google/technology/ai/' },
  { id: 'microsoft-ai', name: 'Microsoft AI', url: 'https://news.microsoft.com/source/topics/ai/feed/', category: 'llm' as const, homepage: 'https://news.microsoft.com/source/topics/ai/' },
  { id: 'aws-ml', name: 'AWS Machine Learning', url: 'https://aws.amazon.com/blogs/machine-learning/feed/', category: 'research' as const, homepage: 'https://aws.amazon.com/blogs/machine-learning/' },
  { id: 'nvidia-blog', name: 'NVIDIA Blog', url: 'https://blogs.nvidia.com/feed/', category: 'chip' as const, homepage: 'https://blogs.nvidia.com/' },
  { id: 'cloudflare-ai', name: 'Cloudflare AI', url: 'https://blog.cloudflare.com/tag/ai/rss/', category: 'oss' as const, homepage: 'https://blog.cloudflare.com/tag/ai/' },
  // AI 工具与产品媒体
  { id: 'producthunt', name: 'Product Hunt', url: 'https://www.producthunt.com/feed', category: 'app' as const, homepage: 'https://www.producthunt.com/', keywords: ['ai', 'gpt', 'llm', 'agent', 'model', 'copilot', 'claude', 'gemini', 'automation', 'machine learning', 'prompt'] },
  { id: 'the-decoder', name: 'The Decoder', url: 'https://the-decoder.com/feed/', category: 'app' as const, homepage: 'https://the-decoder.com/' },
  { id: 'ars-technica', name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/technology-lab', category: 'app' as const, homepage: 'https://arstechnica.com/ai/' },
  { id: 'latent-space', name: 'Latent Space', url: 'https://www.latent.space/feed', category: 'coding' as const, homepage: 'https://www.latent.space/' },
  { id: 'import-ai', name: 'Import AI', url: 'https://importai.substack.com/feed', category: 'research' as const, homepage: 'https://importai.substack.com/' },
  { id: 'tldr-ai', name: 'TLDR AI', url: 'https://tldr.tech/api/rss/ai', category: 'app' as const, homepage: 'https://tldr.tech/ai' },
  // 中文媒体
  { id: 'qbitai', name: '量子位', url: 'https://www.qbitai.com/feed', category: 'llm' as const, homepage: 'https://www.qbitai.com/' },
];

/** GitHub Releases 监控列表：只采集官方仓库的正式发布，避免猜测版本。 */
export const GITHUB_RELEASE_WATCHLIST = [
  'ollama/ollama',
  'modelcontextprotocol/servers',
  'langchain-ai/langchain',
  'langchain-ai/langgraph',
  'vllm-project/vllm',
  'anthropics/claude-code',
  'openai/codex',
  'google-gemini/gemini-cli',
  'cline/cline',
  'continuedev/continue',
  'langgenius/dify',
  'n8n-io/n8n',
  'browser-use/browser-use',
  'comfyanonymous/ComfyUI',
];

export const GITHUB_SEARCHES: { id: string; query: string; label: string }[] = [
  { id: 'llm-stars', query: 'topic:llm stars:>800', label: 'LLM 热门项目' },
  { id: 'agent-emerging', query: 'topic:ai-agent stars:>200', label: 'AI Agent 项目' },
  { id: 'ai-tools', query: 'topic:ai-tools stars:>300', label: 'AI 工具项目' },
  { id: 'mcp-server', query: 'topic:mcp-server stars:>150', label: 'MCP Server 项目' },
  { id: 'new-ai', query: 'topic:artificial-intelligence created:>2026-01-01 stars:>200', label: '新兴 AI 项目' },
];

export const HN_QUERIES = ['AI', 'LLM', 'OpenAI', 'Anthropic', 'agent', 'MCP'];

/** Reddit 社区入口已不再提供公开 RSS，相关讨论信号由 Hacker News 与 Show HN 覆盖。 */
/** Hugging Face Spaces 趋势榜：发现可直接试用的 AI 工具与应用。 */
export const HF_SPACES_LIMIT = 12;
