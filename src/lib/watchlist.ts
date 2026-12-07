import { useCallback, useEffect, useState } from 'react';
import type { NewsItem } from '../types';

const STORAGE_KEY = 'ai-radar:watchlist';
const DEFAULT_KEYWORDS: string[] = [];

function loadKeywords(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_KEYWORDS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 20)
      : DEFAULT_KEYWORDS;
  } catch {
    return DEFAULT_KEYWORDS;
  }
}

export function matchesWatchlist(item: NewsItem, keywords: string[]): string[] {
  if (!keywords.length) return [];
  const haystack = `${item.title} ${item.titleZh ?? ''} ${item.summary} ${item.tags.join(' ')} ${item.source}`.toLowerCase();
  return keywords.filter((kw) => haystack.includes(kw.toLowerCase()));
}

export function useWatchlist() {
  const [keywords, setKeywords] = useState<string[]>(loadKeywords);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(keywords));
    } catch {
      // ignore quota errors
    }
  }, [keywords]);

  const add = useCallback((word: string) => {
    const cleaned = word.trim();
    if (!cleaned) return;
    setKeywords((prev) => {
      if (prev.some((w) => w.toLowerCase() === cleaned.toLowerCase())) return prev;
      return [...prev, cleaned].slice(0, 20);
    });
  }, []);

  const remove = useCallback((word: string) => {
    setKeywords((prev) => prev.filter((w) => w !== word));
  }, []);

  const clear = useCallback(() => setKeywords([]), []);

  return { keywords, add, remove, clear };
}
