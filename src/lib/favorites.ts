import { useCallback, useEffect, useState } from 'react';

const KEY = 'ai-radar:favorites';

function read(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function useFavorites(): {
  favorites: Set<string>;
  toggle: (id: string) => void;
  has: (id: string) => boolean;
  clear: () => void;
} {
  const [list, setList] = useState<string[]>(read);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }, [list]);

  const toggle = useCallback((id: string) => {
    setList((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev].slice(0, 300)));
  }, []);

  const clear = useCallback(() => setList([]), []);

  const favorites = new Set(list);
  return { favorites, toggle, has: (id: string) => favorites.has(id), clear };
}
