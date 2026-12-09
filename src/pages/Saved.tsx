import { Bookmark, Check, Copy, Download, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LatestPayload, NewsItem } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { NewsRow } from '../components/NewsRow';
import { Button, EmptyState, ErrorState, LoadingBlock } from '../components/ui';

function buildMarkdown(items: NewsItem[], lang: 'zh' | 'en'): string {
  const lines = [
    `# AI Radar Bookmarks (${new Date().toISOString().slice(0, 10)})`,
    '',
    ...items.map((item, idx) => {
      const title = lang === 'en' ? item.title : (item.titleZh ?? item.title);
      const summary = lang === 'en' && item.summaryEn ? item.summaryEn : item.summary;
      return `${idx + 1}. **[${title}](${item.url})** — ${item.source} (${item.importance}/100)\n   ${summary}`;
    }),
    '',
  ];
  return lines.join('\n');
}

export function Saved({
  onOpenItem,
  favorites,
  toggleFavorite,
  clearFavorites,
}: {
  onOpenItem: (item: NewsItem) => void;
  favorites: Set<string>;
  toggleFavorite: (id: string) => void;
  clearFavorites: () => void;
}) {
  const { t, lang } = useI18n();
  const { data, loading, error, reload } = useApi<LatestPayload>('/api/latest');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState(false);

  const items = useMemo(() => {
    const all = (data?.news ?? []).filter((n) => favorites.has(n.id));
    if (!q.trim()) return all;
    const kw = q.trim().toLowerCase();
    return all.filter((n) =>
      `${n.title} ${n.titleZh ?? ''} ${n.summary} ${n.tags.join(' ')} ${n.source}`.toLowerCase().includes(kw),
    );
  }, [data, favorites, q]);

  async function handleCopyMarkdown() {
    if (!items.length) return;
    try {
      await navigator.clipboard.writeText(buildMarkdown(items, lang));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleDownloadMarkdown() {
    if (!items.length) return;
    const blob = new Blob([buildMarkdown(items, lang)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-radar-saved-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-[1240px] px-3.5 py-6 sm:px-4 sm:py-8 lg:px-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6 sm:gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-[21px] font-semibold tracking-[-0.03em] text-ink sm:text-[24px]">
            <Bookmark size={19} className="text-[color:var(--accent)] sm:h-5 sm:w-5" />
            {t('saved.title')}
          </h1>
          <p className="mt-1.5 text-[12.5px] text-muted">{t('saved.subtitle')}</p>
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCopyMarkdown}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? t('common.copied') : t('saved.copyMd')}
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadMarkdown}>
              <Download size={13} />
              {t('saved.exportMd')}
            </Button>
            <Button variant="ghost" size="sm" onClick={clearFavorites}>
              <Trash2 size={13} />
              {t('saved.clear')}
            </Button>
          </div>
        )}
      </header>

      {favorites.size > 0 && (
        <div className="panel mb-5 p-3">
          <div className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3">
            <Search size={14} className="shrink-0 text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('common.searchPlaceholder')}
              className="h-10 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint sm:h-9 sm:text-[13px]"
            />
          </div>
        </div>
      )}

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title={t('saved.empty')} hint={t('saved.emptyHint')} />
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <NewsRow
              key={item.id}
              item={item}
              index={idx + 1}
              onOpen={onOpenItem}
              favorited={favorites.has(item.id)}
              onToggleFavorite={toggleFavorite}
            />
          ))}
        </div>
      )}
    </div>
  );
}
