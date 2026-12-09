import { Bookmark, Code2, Flame, Layers, Sparkles, ThumbsUp } from 'lucide-react';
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
  matchedKeywords = [],
  focused = false,
}: {
  item: NewsItem;
  index?: number;
  onOpen: (item: NewsItem) => void;
  favorited?: boolean;
  onToggleFavorite: (id: string) => void;
  showScore?: boolean;
  matchedKeywords?: string[];
  focused?: boolean;
}) {
  const { t, lang, category } = useI18n();

  function handleFavorite(e: MouseEvent) {
    e.stopPropagation();
    onToggleFavorite(item.id);
  }

  const displayTitle = lang === 'en' ? item.title : (item.titleZh ?? item.title);
  const displaySummary = lang === 'en' && item.summaryEn ? item.summaryEn : item.summary;

  return (
    <article
      onClick={() => onOpen(item)}
      className={cn(
        'panel panel-hover group cursor-pointer px-3.5 py-3 sm:px-4 sm:py-3.5',
        matchedKeywords.length > 0 && 'border-[color:var(--accent)]/40',
        focused && 'ring-1 ring-[color:var(--accent)] bg-elevated',
      )}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(item);
      }}
    >
      <div className="flex items-start gap-2.5 sm:gap-3.5">
        {index != null && (
          <span className="num mt-[3px] hidden w-5 shrink-0 text-[11.5px] tabular-nums text-faint sm:inline-block">
            {String(index).padStart(2, '0')}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-faint sm:gap-x-2">
            {index != null && (
              <span className="num font-medium tabular-nums text-faint sm:hidden">
                #{String(index).padStart(2, '0')}
              </span>
            )}
            <span className="text-[color:var(--accent)]/90">{category(item.category)}</span>
            <span className="text-line">/</span>
            <span className="max-w-[140px] truncate sm:max-w-none">{item.source}</span>
            <span className="text-line">·</span>
            <span>{relativeTime(item.publishedAt, lang)}</span>
            {item.analysisMode === 'ai' && (
              <span className="inline-flex items-center gap-0.5 text-[color:var(--accent)]">
                <Sparkles size={10} /> AI
              </span>
            )}
            {item.alsoReportedBy.length > 0 && (
              <span className="inline-flex items-center gap-1 text-faint" title={item.alsoReportedBy.join(', ')}>
                <Layers size={11} /> +{item.alsoReportedBy.length}
              </span>
            )}
            {item.paperMeta?.upvotes != null && item.paperMeta.upvotes > 0 && (
              <span className="num inline-flex items-center gap-0.5 text-faint">
                <ThumbsUp size={10} /> {item.paperMeta.upvotes}
              </span>
            )}
            {item.paperMeta?.repoUrl && (
              <a
                href={item.paperMeta.repoUrl}
                target="_blank"
                rel="noreferrer noopener"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-0.5 text-[color:var(--accent)]/80 hover:underline"
              >
                <Code2 size={11} /> Code
              </a>
            )}
          </div>
          <h3 className="mt-1.5 text-[14px] font-medium leading-[1.48] tracking-[-0.01em] text-ink transition group-hover:text-ink">
            {displayTitle}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted">{displaySummary}</p>
          {(item.tags.length > 0 || matchedKeywords.length > 0) && (
            <div className="mt-2 flex flex-wrap gap-1 sm:mt-2.5 sm:gap-1.5">
              {matchedKeywords.map((kw) => (
                <span
                  key={`wl-${kw}`}
                  className="rounded-md border border-[color:var(--accent)]/40 bg-[color:var(--accent-dim)] px-1.5 py-0.5 text-[10.5px] font-medium text-[color:var(--accent)]"
                >
                  ★ {kw}
                </span>
              ))}
              {item.tags.slice(0, 4).map((tag) => (
                <span key={tag} className="rounded-md bg-elevated px-1.5 py-0.5 text-[10.5px] text-faint">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          {showScore && <ScoreRing value={item.importance} size={36} />}
          <div className="flex items-center gap-0.5 sm:gap-1">
            <span className="num inline-flex items-center gap-0.5 text-[10px] text-faint">
              <Flame size={10} /> {item.heat}
            </span>
            <button
              onClick={handleFavorite}
              className={cn(
                'grid h-7 w-7 place-items-center rounded-md transition sm:h-6 sm:w-6',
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
