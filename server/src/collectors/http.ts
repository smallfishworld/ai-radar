import { config } from '../config';

const HOST_MIN_INTERVAL_MS: Record<string, number> = {
  'api.github.com': 1000,
  'hn.algolia.com': 250,
  'export.arxiv.org': 3000,
  'huggingface.co': 400,
};

const hostNextAt = new Map<string, number>();

async function respectHost(url: string): Promise<void> {
  const host = new URL(url).hostname;
  const interval = HOST_MIN_INTERVAL_MS[host] ?? 150;
  const now = Date.now();
  const next = hostNextAt.get(host) ?? 0;
  const wait = Math.max(0, next - now);
  hostNextAt.set(host, Math.max(now, next) + interval);
  if (wait > 0) await sleep(wait);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  accept?: string;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 15000;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      await respectHost(url);
      const headers: Record<string, string> = {
        'user-agent': config.userAgent,
        accept: options.accept ?? 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...options.headers,
      };
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        const body = await res.text().catch(() => '');
        throw new HttpError(`HTTP ${res.status} ${res.statusText} ${body.slice(0, 120)}`, res.status, retryable);
      }
      return await res.text();
    } catch (error) {
      lastError = error as Error;
      const retryable = error instanceof HttpError ? error.retryable : true;
      if (!retryable || attempt === retries) break;
      // 指数退避 + 抖动，降低被限流的概率
      const backoff = Math.min(8000, 600 * 2 ** attempt) + Math.random() * 250;
      await sleep(backoff);
    }
  }
  throw lastError ?? new Error('fetch failed');
}

export async function fetchJSON<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const text = await fetchText(url, { ...options, accept: 'application/json' });
  return JSON.parse(text) as T;
}
