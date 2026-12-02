import { Bookmark, Flame, Layers } from 'lucide-react';
import type { MouseEvent } from 'react';
import type { NewsItem } from '../types';
import { useI18n } from '../lib/i18n';
import { relativeTime } from '../lib/format';
import { cn, ScoreRing } from './ui';

export function NewsRow({
  item,
  index,
  onOpen,
  favorited,
  onToggleFavorite,
  showScore = true,
}: {
  item: NewsItem;
  index?: number;
  onOpen: (item: NewsItem) => void;
  favorited?: boolean;
  onToggleFavorite: (id: string) => void;
  showScore?: boolean;
}) {
  const { t, lang, category } = useI18n();

  function handleFavorite(e: MouseEvent) {
    e.stopPropagation();
    onToggleFavorite(item.id);
  }

  return (
    <article
      onClick={() => onOpen(item)}
      className="panel panel-hover group cursor-pointer px-4 py-3.5"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(item);
      }}
    >
      <div className="flex items-start gap-3.5">
        {index != null && (
          <span className="num mt-[3px] w-5 shrink-0 text-[11.5px] tabular-nums text-faint">
            {String(index).padStart(2, '0')}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint">
            <span className="text-[color:var(--accent)]/90">{category(item.category)}</span>
            <span className="text-line">/</span>
            <span>{item.source}</span>
            <span className="text-line">·</span>
            <span>{relativeTime(item.publishedAt, lang)}</span>
            {item.alsoReportedBy.length > 0 && (
              <span className="inline-flex items-center gap-1 text-faint" title={item.alsoReportedBy.join(', ')}>
                <Layers size={11} /> +{item.alsoReportedBy.length}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-[14px] font-medium leading-[1.5] tracking-[-0.01em] text-ink transition group-hover:text-ink">
            {item.titleZh ?? item.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted">{item.summary}</p>
          {item.tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {item.tags.slice(0, 4).map((tag) => (
                <span key={tag} className="rounded-md bg-elevated px-1.5 py-0.5 text-[10.5px] text-faint">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          {showScore && <ScoreRing value={item.importance} size={38} />}
          <div className="flex items-center gap-1">
            <span className="num inline-flex items-center gap-0.5 text-[10px] text-faint">
              <Flame size={10} /> {item.heat}
            </span>
            <button
              onClick={handleFavorite}
              className={cn(
                'grid h-6 w-6 place-items-center rounded-md transition',
                favorited ? 'text-[color:var(--accent)]' : 'text-faint hover:text-ink',
              )}
              title={favorited ? t('common.favorited') : t('common.favorite')}
              aria-label={t('common.favorite')}
            >
              <Bookmark size={13} fill={favorited ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
