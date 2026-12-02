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

export function resetBudget(): void {
  tokensUsed = 0;
}

export function budgetUsed(): number {
  return tokensUsed;
}

export function isAiEnabled(): boolean {
  return config.ai.enabled && Boolean(config.ai.apiKey);
}

interface ChatResponse {
  choices?: { message?: { content?: string } }[];
  usage?: { total_tokens?: number };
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

async function callOnce(model: string, messages: ChatMessage[], temperature: number, maxTokens: number, jsonMode: boolean): Promise<unknown> {
  const body: Record<string, unknown> = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
  };
  if (jsonMode) body.response_format = { type: 'json_object' };

  const res = await fetch(`${config.ai.baseUrl}/chat/completions`, {
    method: 'POST',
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
 * 失败时按模型回退链重试；不可用时返回 null，让调用方降级到规则模式。
 */
export async function chatJSON(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
): Promise<unknown | null> {
  if (!isAiEnabled()) return null;
  if (tokensUsed >= config.ai.tokenBudgetPerRun) return null;

  const models = [config.ai.model, ...config.ai.fallbackModels];
  const temperature = options.temperature ?? config.ai.temperature;
  const maxTokens = options.maxTokens ?? 900;

  for (const model of models) {
    for (const jsonMode of [true, false]) {
      await limiter.acquire();
      try {
        return await callOnce(model, messages, temperature, maxTokens, jsonMode);
      } catch (error) {
        const status = (error as { status?: number }).status;
        // 模型不支持 JSON 模式时退回普通模式再试一次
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
