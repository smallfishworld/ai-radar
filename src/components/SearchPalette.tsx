import { ArrowUpRight, Loader2, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchApi } from '../lib/api';
import type { NewsItem } from '../types';
import { useI18n } from '../lib/i18n';
import { relativeTime } from '../lib/format';

interface SearchResponse {
  items: NewsItem[];
  total: number;
}

export function SearchPalette({ open, onClose, onOpenItem }: { open: boolean; onClose: () => void; onOpenItem: (item: NewsItem) => void }) {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      setQuery('');
      setItems([]);
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handle = setTimeout(() => {
      const controller = new AbortController();
      setLoading(true);
      fetchApi<SearchResponse>(`/api/news?q=${encodeURIComponent(query)}&limit=8&sort=importance`, controller.signal)
        .then((res) => {
          setItems(res.items);
          setActive(0);
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(handle);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive((a) => Math.min(items.length - 1, a + 1));
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((a) => Math.max(0, a - 1));
      }
      if (e.key === 'Enter' && items[active]) {
        onOpenItem(items[active]);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, active, onClose, onOpenItem]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-4 sm:px-4 sm:pt-[12vh]">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-[600px] overflow-hidden rounded-2xl border border-line-strong bg-panel shadow-soft animate-rise">
        <div className="flex items-center gap-2.5 border-b border-line px-3.5 sm:px-4">
          <Search size={15} className="shrink-0 text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('common.searchPlaceholder')}
            className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint sm:text-[13.5px]"
          />
          {loading && <Loader2 size={14} className="animate-spin text-faint" />}
          <button onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-faint sm:h-8 sm:w-8 hover:bg-elevated hover:text-ink" aria-label={t('common.close')}>
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[65dvh] overflow-y-auto overscroll-contain p-2 sm:max-h-[52vh]">
          {items.length === 0 && !loading && (
            <p className="px-3 py-8 text-center text-[12.5px] text-faint">{t('feed.noResults')}</p>
          )}
          {items.map((item, index) => (
            <button
              key={item.id}
              onMouseEnter={() => setActive(index)}
              onClick={() => {
                onOpenItem(item);
                onClose();
              }}
              className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                index === active ? 'bg-elevated' : 'hover:bg-elevated'
              }`}
            >
              <span className="num mt-0.5 w-6 shrink-0 text-[11px] text-faint">{item.importance}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] text-ink">{lang === 'en' ? item.title : (item.titleZh ?? item.title)}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-faint">
                  {item.source} · {relativeTime(item.publishedAt, lang)}
                </span>
              </span>
              <ArrowUpRight size={13} className="mt-1 shrink-0 text-faint" />
            </button>
          ))}
        </div>
        <div className="border-t border-line px-4 py-2 text-[11px] text-faint">{t('common.searchHint')}</div>
      </div>
    </div>
  );
}
