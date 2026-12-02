import { Bookmark, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { NewsItem } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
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
  initialQuery = '',
}: {
  onOpenItem: (item: NewsItem) => void;
  favorites: Set<string>;
  toggleFavorite: (id: string) => void;
  initialQuery?: string;
}) {
  const { t, category } = useI18n();
  const [q, setQ] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const [cat, setCat] = useState('');
  const [days, setDays] = useState('0');
  const [sort, setSort] = useState('latest');
  const [favOnly, setFavOnly] = useState(false);
  const [visible, setVisible] = useState(20);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(q), 260);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    setVisible(20);
  }, [debounced, cat, days, sort, favOnly]);

  const path = useMemo(() => {
    const params = new URLSearchParams({ limit: '60', sort });
    if (debounced.trim()) params.set('q', debounced.trim());
    if (cat) params.set('category', cat);
    if (days !== '0') params.set('days', days);
    return `/api/news?${params.toString()}`;
  }, [debounced, cat, days, sort]);

  const { data, loading, error, reload } = useApi<NewsResponse>(path);
  const items = useMemo(() => {
    const list = data?.items ?? [];
    return favOnly ? list.filter((i) => favorites.has(i.id)) : list;
  }, [data, favOnly, favorites]);

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 lg:px-6">
      <header className="mb-6">
        <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink">{t('feed.title')}</h1>
        <p className="mt-1.5 text-[12.5px] text-muted">{t('feed.subtitle')}</p>
      </header>

      <div className="panel mb-5 p-3">
        <div className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3">
          <Search size={14} className="text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('feed.searchPlaceholder')}
            className="h-9 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-faint"
          />
          {q && (
            <button onClick={() => setQ('')} className="text-[11px] text-faint hover:text-ink">
              {t('common.close')}
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-faint">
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

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-faint">{t('feed.time')}</span>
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
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-faint">{t('feed.sort')}</span>
            {[
              ['latest', t('feed.sort.latest')],
              ['importance', t('feed.sort.importance')],
              ['heat', t('feed.sort.heat')],
            ].map(([value, label]) => (
              <ChipButton key={value} active={sort === value} onClick={() => setSort(value)}>
                {label}
              </ChipButton>
            ))}
          </div>
          <button
            onClick={() => setFavOnly((v) => !v)}
            className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] transition ${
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

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('feed.noResults')}
          hint={favOnly ? t('common.emptyHint') : t('feed.noResultsHint')}
        />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between text-[11.5px] text-faint">
            <span>{t('feed.results', { n: items.length })}</span>
            {loading && <span>{t('common.loading')}…</span>}
          </div>
          <div className="space-y-2.5">
            {items.slice(0, visible).map((item) => (
              <NewsRow
                key={item.id}
                item={item}
                onOpen={onOpenItem}
                favorited={favorites.has(item.id)}
                onToggleFavorite={toggleFavorite}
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
