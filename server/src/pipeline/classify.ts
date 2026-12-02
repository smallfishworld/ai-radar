import type { Category } from '../types';

export const CATEGORY_ZH: Record<Category, string> = {
  llm: 'AI 大模型',
  agent: 'AI Agent',
  coding: 'AI 编程',
  mcp: 'MCP 与 Skills',
  oss: '开源项目',
  multimodal: '多模态 AI',
  app: 'AI 应用与产品',
  chip: '芯片与算力',
  research: '学术研究',
  business: 'AI 商业动态',
  policy: '行业政策',
};

interface Rule {
  category: Category;
  weight: number;
  keywords: string[];
}

const RULES: Rule[] = [
  {
    category: 'mcp',
    weight: 1.5,
    keywords: ['mcp', 'model context protocol', 'agent skills', 'tool server', 'skills'],
  },
  {
    category: 'coding',
    weight: 1.3,
    keywords: ['coding agent', 'code generation', 'copilot', 'cursor', 'claude code', 'swe-bench', 'programming', 'ide', '代码', '编程'],
  },
  {
    category: 'agent',
    weight: 1.2,
    keywords: ['agent', 'agentic', 'multi-agent', 'autonomous', 'computer use', 'tool use', 'workflow', '智能体'],
  },
  {
    category: 'llm',
    weight: 1.15,
    keywords: ['gpt', 'claude', 'gemini', 'llm', 'foundation model', 'reasoning model', 'context window', 'deepseek', 'qwen', 'llama', 'mistral', 'grok', 'kimi', 'glm', '大模型'],
  },
  {
    category: 'multimodal',
    weight: 1.15,
    keywords: ['multimodal', 'vision-language', 'image generation', 'video generation', 'text-to-image', 'diffusion', 'speech', 'audio model', 'sora', 'veo', '多模态'],
  },
  {
    category: 'chip',
    weight: 1.35,
    keywords: ['gpu', 'nvidia', 'tpu', 'chip', 'compute cluster', 'h100', 'b200', 'data center', 'inference cost', 'asic', '算力', '芯片'],
  },
  {
    category: 'policy',
    weight: 1.35,
    keywords: ['regulation', 'policy', 'eu ai act', 'legislation', 'government', 'compliance', '监管', '法案', '政策'],
  },
  {
    category: 'research',
    weight: 1.05,
    keywords: ['paper', 'research', 'benchmark', 'arxiv', 'state-of-the-art', 'sota', 'study', '论文', '研究'],
  },
  {
    category: 'business',
    weight: 0.95,
    keywords: ['funding', 'raises', 'valuation', 'acquisition', 'ipo', 'revenue', 'partnership', '融资', '收购', '估值'],
  },
  {
    category: 'oss',
    weight: 0.95,
    keywords: ['open source', 'open-source', 'github', 'apache 2.0', 'open weights', 'hugging face', '开源'],
  },
  {
    category: 'app',
    weight: 0.8,
    keywords: ['launches', 'app', 'product', 'feature', 'assistant', 'chatbot', 'users', '产品', '上线'],
  },
];

const TAG_DICTIONARY: { tag: string; keywords: string[] }[] = [
  { tag: 'OpenAI', keywords: ['openai', 'gpt-', 'gpt ', 'chatgpt', 'o3', 'o4'] },
  { tag: 'Anthropic', keywords: ['anthropic', 'claude'] },
  { tag: 'Google', keywords: ['google', 'gemini', 'deepmind'] },
  { tag: 'DeepSeek', keywords: ['deepseek'] },
  { tag: 'Qwen', keywords: ['qwen', '通义'] },
  { tag: 'Meta', keywords: ['meta ai', 'llama'] },
  { tag: 'Mistral', keywords: ['mistral'] },
  { tag: 'xAI', keywords: ['xai', 'grok'] },
  { tag: 'Moonshot', keywords: ['moonshot', 'kimi'] },
  { tag: '智谱', keywords: ['zhipu', 'glm', '智谱'] },
  { tag: 'MiniMax', keywords: ['minimax'] },
  { tag: 'Agent', keywords: ['agent', '智能体'] },
  { tag: 'MCP', keywords: ['mcp', 'model context protocol'] },
  { tag: 'RAG', keywords: ['rag', 'retrieval-augmented', '检索增强'] },
  { tag: '推理模型', keywords: ['reasoning', 'chain-of-thought', '推理模型', 'o1', 'o3', 'r1'] },
  { tag: '开源', keywords: ['open source', 'open-source', 'open weights', 'apache 2.0', '开源'] },
  { tag: '多模态', keywords: ['multimodal', 'vision', 'image', 'video', 'audio', '多模态'] },
  { tag: '编码助手', keywords: ['copilot', 'cursor', 'claude code', 'coding agent', 'ide'] },
  { tag: '算力', keywords: ['gpu', 'nvidia', 'tpu', 'compute', '算力', '芯片'] },
  { tag: '评测', keywords: ['benchmark', 'eval', 'evaluation', '排行榜', '评测'] },
  { tag: '安全对齐', keywords: ['safety', 'alignment', 'jailbreak', '安全', '对齐'] },
  { tag: '融资', keywords: ['funding', 'valuation', 'raises', '融资', '估值'] },
  { tag: '监管', keywords: ['regulation', 'policy', 'act', '监管', '法案'] },
];

export function classify(text: string, suggested?: Category): { category: Category; scores: Record<string, number> } {
  const lower = text.toLowerCase();
  const scores: Record<string, number> = {};
  for (const rule of RULES) {
    let hits = 0;
    for (const keyword of rule.keywords) {
      if (lower.includes(keyword)) hits += 1;
    }
    if (hits > 0) scores[rule.category] = hits * rule.weight;
  }
  if (suggested) scores[suggested] = (scores[suggested] ?? 0) + 0.6;

  let best: Category = suggested ?? 'app';
  let bestScore = 0;
  for (const [category, score] of Object.entries(scores)) {
    if (score > bestScore) {
      best = category as Category;
      bestScore = score;
    }
  }
  return { category: best, scores };
}

export function extractTags(text: string, limit = 5): string[] {
  const lower = text.toLowerCase();
  const found: { tag: string; hits: number }[] = [];
  for (const entry of TAG_DICTIONARY) {
    const hits = entry.keywords.reduce((sum, kw) => (lower.includes(kw) ? sum + 1 : sum), 0);
    if (hits > 0) found.push({ tag: entry.tag, hits });
  }
  found.sort((a, b) => b.hits - a.hits);
  return found.slice(0, limit).map((f) => f.tag);
}

const SIGNAL_KEYWORDS = [
  'release',
  'launch',
  'open source',
  'open-source',
  'benchmark',
  'state-of-the-art',
  'context window',
  'reasoning',
  'agent',
  'mcp',
  'gpu',
  'funding',
  'acquire',
  'regulation',
  'vulnerability',
  '发布',
  '开源',
  '突破',
  '融资',
  '监管',
];

export function techSignal(text: string): number {
  const lower = text.toLowerCase();
  let hits = 0;
  for (const kw of SIGNAL_KEYWORDS) if (lower.includes(kw)) hits += 1;
  return Math.min(100, hits * 14);
}
