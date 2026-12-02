import { decodeEntities, sanitizeUntrusted, stripHtml } from '../utils/text';

export interface FeedEntry {
  title: string;
  link: string;
  summary: string;
  publishedAt: string;
  author: string | null;
}

function pickTag(block: string, tags: string[]): string {
  for (const tag of tags) {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i');
    const m = block.match(re);
    if (m?.[1]) return m[1];
  }
  return '';
}

function pickAtomLink(block: string): string {
  const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)];
  let fallback = '';
  for (const [, attrs] of links) {
    const href = attrs.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    const rel = attrs.match(/rel=["']([^"']+)["']/i)?.[1];
    if (!rel || rel === 'alternate') return decodeEntities(href);
    if (!fallback) fallback = decodeEntities(href);
  }
  return fallback;
}

function cleanText(raw: string): string {
  const withoutCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return sanitizeUntrusted(stripHtml(withoutCdata), 900);
}

function toIso(raw: string): string {
  const text = raw.trim();
  if (!text) return new Date().toISOString();
  const t = Date.parse(text);
  if (Number.isNaN(t)) return new Date().toISOString();
  return new Date(t).toISOString();
}

/** 轻量 RSS 2.0 / Atom 解析器：只提取站点标题、链接、摘要与时间，不执行任何外部内容。 */
export function parseFeed(xml: string): FeedEntry[] {
  const entries: FeedEntry[] = [];
  const blocks = [
    ...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi),
    ...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi),
  ].map((m) => m[0]);

  for (const block of blocks) {
    const title = cleanText(pickTag(block, ['title']));
    const link =
      decodeEntities(pickTag(block, ['link'])).trim() ||
      pickAtomLink(block) ||
      decodeEntities(pickTag(block, ['guid', 'id'])).trim();
    if (!title || !link || !/^https?:/i.test(link)) continue;
    const summary = cleanText(
      pickTag(block, ['description', 'summary', 'content:encoded', 'content']) || title,
    );
    const publishedRaw = pickTag(block, ['pubDate', 'published', 'updated', 'dc:date']);
    const author = cleanText(pickTag(block, ['author', 'dc:creator'])) || null;
    entries.push({
      title,
      link,
      summary,
      publishedAt: toIso(publishedRaw),
      author,
    });
  }
  return entries;
}
