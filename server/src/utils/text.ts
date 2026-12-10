import { createHash } from 'node:crypto';

export function hashId(input: string, len = 16): string {
  return createHash('sha1').update(input).digest('hex').slice(0, len);
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
};

export function decodeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => safeFromCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeFromCode(parseInt(dec, 10)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => ENTITIES[name] ?? m);
}

function safeFromCode(code: number): string {
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

export function stripHtml(input: string): string {
  return decodeEntities(
    input
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/** 外部网页内容是不可信数据：只保留纯文本并限制长度，避免提示词注入与超长内容。 */
export function sanitizeUntrusted(input: string, maxLen = 1600): string {
  let text = stripHtml(input)
    // 去掉零宽字符与常见控制符
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    // 去掉伪造的分隔标签，防止越界
    .replace(/<\/?untrusted[^>]*>/gi, ' ')
    .replace(/<\/?system[^>]*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > maxLen) text = `${text.slice(0, maxLen)}…`;
  return text;
}

const CJK = /[\u4e00-\u9fff]/;

export function tokenize(input: string): string[] {
  const lower = input.toLowerCase();
  const tokens: string[] = [];
  const latin = lower.match(/[a-z0-9][a-z0-9+#.-]{1,}/g) ?? [];
  tokens.push(...latin);
  if (CJK.test(lower)) {
    const cjkChars = lower.replace(/[^\u4e00-\u9fff]/g, '');
    for (let i = 0; i < cjkChars.length - 1; i += 1) {
      tokens.push(cjkChars.slice(i, i + 2));
    }
  }
  return tokens;
}

export function jaccard(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let inter = 0;
  for (const item of setA) if (setB.has(item)) inter += 1;
  return inter / (setA.size + setB.size - inter);
}

export function titleSimilarity(a: string, b: string): number {
  const ta = tokenize(a);
  const tb = tokenize(b);
  return jaccard(ta, tb);
}

export function truncate(input: string, max: number): string {
  const text = input.trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

/** 抽取式摘要：按句切分，取前若干句，绝不编造原文没有的内容。 */
export function extractiveSummary(input: string, maxLen = 180): string {
  const text = sanitizeUntrusted(input, 2000);
  if (!text) return '';
  const sentences = text
    .split(/(?<=[。！？.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  let out = '';
  for (const s of sentences) {
    if (!out) {
      out = s;
    } else if (out.length + s.length + 1 <= maxLen) {
      out += ` ${s}`;
    } else {
      break;
    }
    if (out.length >= maxLen * 0.75) break;
  }
  if (!out) out = text;
  return truncate(out, maxLen);
}

export function firstSentence(input: string): string {
  return extractiveSummary(input, 160);
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

export function hoursSince(iso: string, now = Date.now()): number {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 9999;
  return (now - t) / 36e5;
}

export function daysSince(iso: string, now = Date.now()): number {
  return hoursSince(iso, now) / 24;
}

export function isoNow(): string {
  return new Date().toISOString();
}

export function dateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function beijingDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function weekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    // 跟踪参数会破坏基于 URL 的去重
    const drop = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'ref_src', 'source'];
    for (const key of drop) url.searchParams.delete(key);
    url.hash = '';
    return url.toString();
  } catch {
    return raw;
  }
}

export function safeHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
