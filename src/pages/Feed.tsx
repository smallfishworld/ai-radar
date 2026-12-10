import { Bookmark, Keyboard, Plus, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { NewsItem } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { matchesWatchlist } from '../lib/watchlist';
import { NewsRow } from '../components/NewsRow';
import { ChipButton, EmptyState, ErrorState, Button, LoadingBlock } from '../components/ui';

const CATEGORIES = ['llm', 'agent', 'coding', 'mcp', 'oss', 'multimodal', 'app', 'chip', 'research', 'business', 'policy'];

interface NewsResponse {
  items: NewsItem[];
  total: number;
  hasMore: boolean;
}

export function Feed({
  onOpenItem,
  favorites,
  toggleFavorite,
  watchlist,
  onAddWatch,
  onRemoveWatch,
  initialQuery = '',
}: {
  onOpenItem: (item: NewsItem) => void;
  favorites: Set<string>;
  toggleFavorite: (id: string) => void;
  watchlist: string[];
  onAddWatch: (word: string) => void;
  onRemoveWatch: (word: string) => void;
  initialQuery?: string;
}) {
  const { t, category } = useI18n();
  const [q, setQ] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const [cat, setCat] = useState('');
  const [days, setDays] = useState('0');
  const [sort, setSort] = useState('latest');
  const [favOnly, setFavOnly] = useState(false);
  const [watchOnly, setWatchOnly] = useState(false);
  const [watchInput, setWatchInput] = useState('');
  const [visible, setVisible] = useState(20);
  const [focusIdx, setFocusIdx] = useState(-1);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(q), 200);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    setVisible(20);
    setFocusIdx(-1);
  }, [debounced, cat, days, sort, favOnly, watchOnly]);

  const path = useMemo(() => {
    const params = new URLSearchParams({ limit: '200', sort });
    if (debounced.trim()) params.set('q', debounced.trim());
    if (cat) params.set('category', cat);
    if (days !== '0') params.set('days', days);
    return `/api/news?${params.toString()}`;
  }, [debounced, cat, days, sort]);

  const { data, loading, error, reload } = useApi<NewsResponse>(path);

  const items = useMemo(() => {
    let list = data?.items ?? [];
    if (favOnly) list = list.filter((i) => favorites.has(i.id));
    if (watchOnly && watchlist.length) {
      list = list.filter((i) => matchesWatchlist(i, watchlist).length > 0);
    }
    return list;
  }, [data, favOnly, watchOnly, favorites, watchlist]);

  const shown = useMemo(() => items.slice(0, visible), [items, visible]);

  // 极客键盘快捷键：J/K 上下移动，Enter 打开详情，S 收藏，O 打开原文
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!shown.length) return;

      if (e.key === 'j') {
        e.preventDefault();
        setFocusIdx((prev) => Math.min(shown.length - 1, prev + 1));
      } else if (e.key === 'k') {
        e.preventDefault();
        setFocusIdx((prev) => Math.max(0, prev <= 0 ? 0 : prev - 1));
      } else if (e.key === 'Enter' && focusIdx >= 0 && shown[focusIdx]) {
        e.preventDefault();
        onOpenItem(shown[focusIdx]);
      } else if (e.key === 's' && focusIdx >= 0 && shown[focusIdx]) {
        e.preventDefault();
        toggleFavorite(shown[focusIdx].id);
      } else if (e.key === 'o' && focusIdx >= 0 && shown[focusIdx]) {
        e.preventDefault();
        window.open(shown[focusIdx].url, '_blank', 'noopener,noreferrer');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, focusIdx, onOpenItem, toggleFavorite]);

  function handleWatchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!watchInput.trim()) return;
    onAddWatch(watchInput.trim());
    setWatchInput('');
  }

  return (
    <div className="mx-auto max-w-[1240px] px-3.5 py-6 sm:px-4 sm:py-8 lg:px-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
        <div>
          <h1 className="text-[21px] font-semibold tracking-[-0.03em] text-ink sm:text-[24px]">{t('feed.title')}</h1>
          <p className="mt-1.5 text-[12.5px] text-muted">{t('feed.subtitle')}</p>
        </div>
        <span className="hidden items-center gap-1.5 text-[11px] text-faint md:inline-flex">
          <Keyboard size={12} />
          <span>{t('feed.shortcuts')}</span>
        </span>
      </header>

      <div className="panel mb-5 p-3">
        <div className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3">
          <Search size={14} className="shrink-0 text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('feed.searchPlaceholder')}
            className="h-10 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint sm:h-9 sm:text-[13px]"
          />
          {q && (
            <button onClick={() => setQ('')} className="min-h-9 shrink-0 px-1.5 text-[11px] text-faint hover:text-ink sm:min-h-0 sm:px-0">
              {t('common.close')}
            </button>
          )}
        </div>

        <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <span className="mr-1 inline-flex shrink-0 items-center gap-1 text-[11px] text-faint">
            <SlidersHorizontal size={11} /> {t('feed.category')}
          </span>
          <ChipButton active={cat === ''} onClick={() => setCat('')}>
            {t('common.all')}
          </ChipButton>
          {CATEGORIES.map((c) => (
            <ChipButton key={c} active={cat === c} onClick={() => setCat(cat === c ? '' : c)}>
              {category(c)}
            </ChipButton>
          ))}
        </div>

        {/* Watchlist keywords */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
          <span className="inline-flex items-center gap-1 text-[11px] text-faint">
            <Star size={11} className="text-[color:var(--accent)]" /> {t('feed.watchlist')}
          </span>
          {watchlist.map((kw) => (
            <span
              key={kw}
              className="inline-flex h-8 max-w-full items-center rounded-md border border-[color:var(--accent)]/40 bg-[color:var(--accent-dim)] pl-2 text-[11.5px] text-[color:var(--accent)] sm:h-6 sm:text-[11px]"
            >
              <span className="truncate" title={kw}>{kw}</span>
              <button
                type="button"
                onClick={() => onRemoveWatch(kw)}
                className="grid h-full w-8 shrink-0 place-items-center opacity-70 hover:opacity-100 sm:w-6"
                aria-label={`Remove ${kw}`}
              >
                <X size={10} />
              </button>
            </span>
          ))}
          <form onSubmit={handleWatchSubmit} className="inline-flex items-center">
            <input
              value={watchInput}
              onChange={(e) => setWatchInput(e.target.value)}
              placeholder={t('feed.watchlistPlaceholder')}
              className="h-8 w-32 rounded-l-md border border-line bg-bg px-2 text-base text-ink outline-none placeholder:text-faint focus:border-[color:var(--accent)] sm:h-6 sm:w-28 sm:text-[11px]"
            />
            <button
              type="submit"
              className="grid h-8 w-8 place-items-center rounded-r-md border border-l-0 border-line bg-elevated text-muted hover:text-ink sm:h-6 sm:w-6"
              aria-label={t('feed.watchlistAdd')}
            >
              <Plus size={12} className="sm:h-[11px] sm:w-[11px]" />
            </button>
          </form>
          {watchlist.length > 0 && (
            <ChipButton active={watchOnly} onClick={() => setWatchOnly((v) => !v)}>
              {t('feed.watchOnly')}
            </ChipButton>
          )}
        </div>

        <div className="mt-2.5 flex flex-col gap-2 border-t border-line pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:overflow-visible sm:pb-0">
            <span className="shrink-0 text-[11px] text-faint">{t('feed.time')}</span>
            {[
              ['0', t('feed.time.all')],
              ['1', t('feed.time.1')],
              ['7', t('feed.time.7')],
              ['30', t('feed.time.30')],
            ].map(([value, label]) => (
              <ChipButton key={value} active={days === value} onClick={() => setDays(value)}>
                {label}
              </ChipButton>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="shrink-0 text-[11px] text-faint">{t('feed.sort')}</span>
            {[
              ['latest', t('feed.sort.latest')],
              ['importance', t('feed.sort.importance')],
              ['heat', t('feed.sort.heat')],
            ].map(([value, label]) => (
              <ChipButton key={value} active={sort === value} onClick={() => setSort(value)}>
                {label}
              </ChipButton>
            ))}
            <button
              onClick={() => setFavOnly((v) => !v)}
              className={`ml-auto inline-flex h-[30px] items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] transition sm:h-auto sm:py-1 ${
                favOnly
                  ? 'border-[color:var(--accent)]/50 bg-[color:var(--accent-dim)] text-[color:var(--accent)]'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              <Bookmark size={12} fill={favOnly ? 'currentColor' : 'none'} />
              {t('common.favoritesOnly')} {favorites.size > 0 && <span className="num">({favorites.size})</span>}
            </button>
          </div>
        </div>
      </div>

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('feed.noResults')}
          hint={favOnly || watchOnly ? t('common.emptyHint') : t('feed.noResultsHint')}
        />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between text-[11.5px] text-faint">
            <span>{t('feed.results', { n: items.length })}</span>
            {loading && <span>{t('common.loading')}…</span>}
          </div>
          <div className="space-y-2.5">
            {shown.map((item, idx) => (
              <NewsRow
                key={item.id}
                item={item}
                onOpen={onOpenItem}
                favorited={favorites.has(item.id)}
                onToggleFavorite={toggleFavorite}
                matchedKeywords={matchesWatchlist(item, watchlist)}
                focused={idx === focusIdx}
              />
            ))}
          </div>
          {visible < items.length && (
            <div className="mt-5 flex justify-center">
              <Button variant="outline" onClick={() => setVisible((v) => v + 20)}>
                {t('common.more')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
