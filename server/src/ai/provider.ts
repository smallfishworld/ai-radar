import { config } from '../config';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

class Semaphore {
  private active = 0;
  private queue: (() => void)[] = [];

  constructor(private readonly limit: number) {}

  async acquire(): Promise<void> {
    if (this.active < this.limit) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => this.queue.push(resolve));
    this.active += 1;
  }

  release(): void {
    this.active -= 1;
    const next = this.queue.shift();
    if (next) next();
  }
}

const limiter = new Semaphore(config.ai.maxConcurrency);
let tokensUsed = 0;
let validatedCount = 0;
let circuitOpen = false;

export function resetBudget(): void {
  tokensUsed = 0;
  validatedCount = 0;
  circuitOpen = false;
}

export function budgetUsed(): number {
  return tokensUsed;
}

export function validatedCalls(): number {
  return validatedCount;
}

export function markValidated(): void {
  validatedCount += 1;
}

export function providerIdentity(): string {
  return JSON.stringify([
    config.ai.baseUrl,
    [config.ai.model, ...config.ai.fallbackModels],
    config.ai.reasoningEffort,
    config.ai.tokenField,
  ]);
}

export function isAiEnabled(): boolean {
  return (config.ai.enabled || config.ai.verify) && Boolean(config.ai.apiKey);
}

interface ChatResponse {
  choices?: { message?: { content?: string } }[];
  usage?: { total_tokens?: number };
}

function validateBaseUrl(raw: string): string {
  const url = new URL(raw);
  const isLocal =
    url.protocol === 'http:' &&
    process.env.GITHUB_ACTIONS !== 'true' &&
    ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !isLocal) {
    throw new Error('AI_API_BASE_URL must use HTTPS');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('AI_API_BASE_URL must not contain credentials, query, or hash');
  }
  return url.href.replace(/\/+$/, '');
}

function extractJson(raw: string): unknown {
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```[a-zA-Z]*\n?/, '').replace(/```$/, '').trim();
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('no JSON object in response');
  return JSON.parse(text.slice(start, end + 1));
}

async function callOnce(
  endpoint: string,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  maxTokens: number,
  jsonMode: boolean,
): Promise<unknown> {
  const body: Record<string, unknown> = {
    model,
    messages,
    [config.ai.tokenField]: maxTokens,
  };
  if (config.ai.reasoningEffort) {
    body.reasoning_effort = config.ai.reasoningEffort;
  } else {
    body.temperature = temperature;
  }
  if (jsonMode) body.response_format = { type: 'json_object' };

  const res = await fetch(`${endpoint}/chat/completions`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${config.ai.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(config.ai.timeoutMs),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`AI HTTP ${res.status}: ${text.slice(0, 200)}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  const data = (await res.json()) as ChatResponse;
  tokensUsed += data.usage?.total_tokens ?? 0;
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('empty AI response');
  return extractJson(content);
}

/**
 * 调用兼容 OpenAI 协议的模型服务，返回已解析的 JSON。
 * 支持模型回退链、JSON 模式降级、401/403/429 熔断以及 token 预算控制。
 */
export async function chatJSON(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
): Promise<unknown | null> {
  if (!isAiEnabled() || circuitOpen) return null;
  if (tokensUsed >= config.ai.tokenBudgetPerRun) return null;

  let endpoint: string;
  try {
    endpoint = validateBaseUrl(config.ai.baseUrl);
  } catch (error) {
    console.warn('[ai] invalid base URL:', (error as Error).message);
    circuitOpen = true;
    return null;
  }

  const models = [...new Set([config.ai.model, ...config.ai.fallbackModels].filter(Boolean))];
  const temperature = options.temperature ?? config.ai.temperature;
  const maxTokens = options.maxTokens ?? config.ai.maxTokens;

  for (const model of models) {
    for (const jsonMode of [true, false]) {
      await limiter.acquire();
      try {
        return await callOnce(endpoint, model, messages, temperature, maxTokens, jsonMode);
      } catch (error) {
        const status = (error as { status?: number }).status;
        if (status === 401 || status === 403 || status === 429) {
          console.warn(`[ai] circuit opened on HTTP ${status}`);
          circuitOpen = true;
          return null;
        }
        if (jsonMode && (status === 400 || status === 422)) continue;
        console.warn(`[ai] model ${model} failed:`, (error as Error).message);
        break;
      } finally {
        limiter.release();
      }
    }
  }
  return null;
}
