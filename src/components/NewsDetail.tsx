import { ArrowUpRight, Bookmark, Code2, Info, Sparkles, ThumbsUp, X } from 'lucide-react';
import { useEffect } from 'react';
import type { NewsItem } from '../types';
import { useI18n } from '../lib/i18n';
import { relativeTime } from '../lib/format';
import { Badge, ScoreRing } from './ui';

export function NewsDetail({
  item,
  related,
  onClose,
  favorited,
  onToggleFavorite,
}: {
  item: NewsItem | null;
  related?: NewsItem[];
  onClose: () => void;
  favorited?: boolean;
  onToggleFavorite: (id: string) => void;
}) {
  const { t, lang, category } = useI18n();

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [item, onClose]);

  if (!item) return null;

  const displayTitle = lang === 'en' ? item.title : (item.titleZh ?? item.title);
  const subTitle = lang === 'en' ? item.titleZh : item.titleZh ? item.title : null;
  const summaryText = lang === 'en' && item.summaryEn ? item.summaryEn : item.summary;
  const impactText = lang === 'en' && item.impactEn ? item.impactEn : item.impact;
  const outlookText = lang === 'en' && item.outlookEn ? item.outlookEn : item.outlook;
  const adviceText = lang === 'en' && item.adviceEn ? item.adviceEn : item.advice;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-[620px] flex-col border-l border-line bg-panel shadow-soft animate-rise">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-2 sm:px-5 sm:py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-faint sm:gap-x-2">
            <span className="shrink-0 text-[color:var(--accent)]">{category(item.category)}</span>
            <span>/</span>
            <span className="max-w-[140px] truncate sm:max-w-none">{item.source}</span>
            <span>·</span>
            <span className="shrink-0">{relativeTime(item.publishedAt, lang)}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => onToggleFavorite(item.id)}
              className={`grid h-11 w-11 place-items-center rounded-lg transition hover:bg-elevated sm:h-8 sm:w-8 ${
                favorited ? 'text-[color:var(--accent)]' : 'text-muted'
              }`}
              aria-label={t('common.favorite')}
            >
              <Bookmark size={16} className="sm:h-[15px] sm:w-[15px]" fill={favorited ? 'currentColor' : 'none'} />
            </button>
            <button
              onClick={onClose}
              className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-elevated hover:text-ink sm:h-8 sm:w-8"
              aria-label={t('common.close')}
            >
              <X size={17} className="sm:h-[16px] sm:w-[16px]" />
            </button>
          </div>
        </div>

        <div className="safe-bottom flex-1 overflow-y-auto overscroll-contain [overflow-wrap:anywhere] px-4 py-4 sm:px-5 sm:py-5">
          <h1 className="text-[17.5px] font-semibold leading-[1.45] tracking-[-0.015em] text-ink sm:text-[19px]">
            {displayTitle}
          </h1>
          {subTitle && <p className="mt-2 text-[12.5px] leading-relaxed text-faint">{subTitle}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-elevated/60 px-3.5 py-3 sm:gap-4 sm:px-4">
            <ScoreRing value={item.importance} size={44} caption={t('common.importance')} />
            <ScoreRing value={item.heat} size={44} caption={t('common.heat')} />
            <div className="ml-auto text-right text-[11px] leading-relaxed text-faint">
              <div>
                {t('feed.credibility')} <span className="num text-muted">{item.credibility}</span>
              </div>
              <div>
                {item.analysisMode === 'ai' ? (
                  <span className="text-[color:var(--accent)]">
                    {item.analysisOrigin === 'cloud-task' ? t('mode.cloudTask') : t('mode.ai')}
                  </span>
                ) : (
                  <span>{t('mode.heuristic')}</span>
                )}
              </div>
            </div>
          </div>

          {item.paperMeta && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-elevated/40 px-3.5 py-2.5 text-[11.5px] text-muted">
              {item.paperMeta.arxivId && <span className="font-mono">arXiv:{item.paperMeta.arxivId}</span>}
              {item.paperMeta.upvotes != null && (
                <span className="num inline-flex items-center gap-1">
                  <ThumbsUp size={12} /> {item.paperMeta.upvotes} upvotes
                </span>
              )}
              {item.paperMeta.repoUrl && (
                <a
                  href={item.paperMeta.repoUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="ml-auto inline-flex items-center gap-1 text-[color:var(--accent)] hover:underline"
                >
                  <Code2 size={13} /> GitHub Code <ArrowUpRight size={12} />
                </a>
              )}
            </div>
          )}

          <section className="mt-6">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{t('feed.facts')}</h2>
            <p className="prose-cn whitespace-pre-line text-[13.5px] leading-[1.85] text-ink/90">{summaryText}</p>
          </section>

          {item.analysisMode === 'ai' ? (
            <div className="mt-6 space-y-4">
              {impactText && <AnalysisBlock icon={<Sparkles size={13} />} label={t('feed.analysis')} text={impactText} />}
              {outlookText && <AnalysisBlock icon={<ArrowUpRight size={13} />} label={t('feed.outlook')} text={outlookText} />}
              {adviceText && <AnalysisBlock icon={<Info size={13} />} label={t('feed.advice')} text={adviceText} />}
            </div>
          ) : (
            <div className="mt-6 flex gap-2.5 rounded-xl border border-line bg-elevated/50 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
              <Info size={14} className="mt-0.5 shrink-0 text-faint" />
              <span>{t('feed.noAnalysis')}</span>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-1.5">
            {item.tags.map((tag) => (
              <Badge key={tag}>{tag}</Badge>
            ))}
          </div>

          {item.alsoReportedBy.length > 0 && (
            <div className="mt-5 text-[12px] text-faint">
              {t('common.alsoReported')}: {item.alsoReportedBy.join(' · ')}
            </div>
          )}

          <a
            href={item.url}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-elevated text-[13px] font-medium text-ink transition hover:border-[color:var(--accent)]/50"
          >
            {t('common.original')} <ArrowUpRight size={14} />
          </a>

          {related && related.length > 0 && (
            <section className="mt-8 border-t border-line pt-5">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{t('feed.related')}</h2>
              <ul className="space-y-2.5">
                {related.map((r) => (
                  <li key={r.id} className="text-[12.5px] leading-relaxed text-muted">
                    <a href={r.url} target="_blank" rel="noreferrer noopener" className="link-underline">
                      {lang === 'en' ? r.title : (r.titleZh ?? r.title)}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}

function AnalysisBlock({ icon, label, text }: { icon: React.ReactNode; label: string; text: string }) {
  return (
    <section className="rounded-xl border border-line bg-elevated/40 px-4 py-3">
      <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
        {icon}
        {label}
      </h3>
      <p className="prose-cn whitespace-pre-line text-[13px] leading-[1.8] text-ink/90">{text}</p>
    </section>
  );
}
