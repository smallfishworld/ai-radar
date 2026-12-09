import { CalendarDays, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Digest, NewsItem, WeeklyReport } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { formatDate } from '../lib/format';
import { NewsRow } from '../components/NewsRow';
import { Badge, EmptyState, ErrorState, LoadingBlock, Panel, SectionHeader } from '../components/ui';

interface ArchiveData {
  dates: { date: string; count: number; top: { id: string; title: string; importance: number } | null }[];
  digests: string[];
  weeks: string[];
}

interface DigestResponse {
  digest: Digest;
  items: NewsItem[];
}

export function Archive({
  onOpenItem,
  favorites,
  toggleFavorite,
}: {
  onOpenItem: (item: NewsItem) => void;
  favorites: Set<string>;
  toggleFavorite: (id: string) => void;
}) {
  const { t, lang } = useI18n();
  const { data, loading, error, reload } = useApi<ArchiveData>('/api/archive');
  const [date, setDate] = useState('');
  const [week, setWeek] = useState('');

  useEffect(() => {
    if (!date && data?.dates.length) setDate(data.dates[0].date);
  }, [data, date]);

  useEffect(() => {
    if (!week && data?.weeks.length) setWeek(data.weeks[0]);
  }, [data, week]);

  const digest = useApi<DigestResponse>(date ? `/api/digest?date=${date}` : null);
  const report = useApi<{ report: WeeklyReport }>(week ? `/api/report?week=${week}` : null);

  return (
    <div className="mx-auto max-w-[1240px] px-3.5 py-6 sm:px-4 sm:py-8 lg:px-6">
      <header className="mb-4 sm:mb-5">
        <h1 className="text-[21px] font-semibold tracking-[-0.03em] text-ink sm:text-[24px]">{t('archive.title')}</h1>
        <p className="mt-1.5 text-[12.5px] text-muted">{t('archive.subtitle')}</p>
      </header>

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={4} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="min-w-0 space-y-4">
            <Panel className="p-3 lg:sticky lg:top-[72px]">
              <div className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                <CalendarDays size={12} /> {t('archive.dates')}
              </div>
              <ul className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 lg:block lg:max-h-[420px] lg:space-y-0.5 lg:overflow-y-auto lg:pb-0 lg:pr-1">
                {(data?.dates ?? []).map((d) => (
                  <li key={d.date} className="shrink-0">
                    <button
                      onClick={() => setDate(d.date)}
                      className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg border px-2.5 py-2 text-left text-[12px] transition lg:w-full lg:border-transparent ${
                        date === d.date
                          ? 'border-[color:var(--accent)]/40 bg-[color:var(--accent-dim)] font-medium text-ink lg:bg-elevated'
                          : 'border-line text-muted hover:bg-elevated/60 hover:text-ink'
                      }`}
                    >
                      <span className="num">{d.date}</span>
                      <span className="num text-[11px] text-faint">{d.count}</span>
                    </button>
                  </li>
                ))}
                {(data?.dates.length ?? 0) === 0 && <p className="px-2 py-4 text-[12px] text-faint">{t('archive.noData')}</p>}
              </ul>
            </Panel>
          </aside>

          <div className="min-w-0 space-y-6">
            <section>
              <SectionHeader
                title={`${t('archive.dailyPicks')} · ${date || '—'}`}
                subtitle={digest.data?.digest.insight}
              />
              {digest.loading ? (
                <LoadingBlock rows={3} />
              ) : (digest.data?.items.length ?? 0) === 0 ? (
                <EmptyState title={t('archive.noData')} hint={t('common.emptyHint')} />
              ) : (
                <div className="space-y-2.5">
                  {digest.data!.items.map((item, i) => (
                    <NewsRow
                      key={item.id}
                      item={item}
                      index={i + 1}
                      onOpen={onOpenItem}
                      favorited={favorites.has(item.id)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              )}
            </section>

            <section>
              <SectionHeader
                title={t('archive.weekly')}
                action={
                  <div className="flex flex-wrap items-center gap-1">
                    {(data?.weeks ?? []).slice(0, 6).map((w) => (
                      <button
                        key={w}
                        onClick={() => setWeek(w)}
                        className={`rounded-md px-2 py-1 text-[11px] transition ${
                          week === w ? 'bg-elevated text-ink' : 'text-faint hover:text-ink'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                }
              />
              {report.data ? (
                <Panel className="p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="accent">{report.data.report.mode === 'ai' ? t('mode.ai') : t('mode.heuristic')}</Badge>
                    <h3 className="text-[13.5px] font-medium text-ink">{report.data.report.title}</h3>
                    <span className="num ml-auto text-[11px] text-faint">
                      {formatDate(report.data.report.generatedAt, lang)}
                    </span>
                  </div>
                  <p className="mt-3 text-[12.5px] leading-[1.8] text-ink/90">{report.data.report.summary}</p>
                  <ul className="mt-3 space-y-2">
                    {report.data.report.bullets.map((b) => (
                      <li key={b} className="flex gap-2 text-[12px] leading-relaxed text-muted">
                        <ChevronRight size={13} className="mt-0.5 shrink-0 text-faint" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 border-t border-line pt-2.5 text-[11px] text-faint">{report.data.report.coverageNote}</p>
                </Panel>
              ) : (
                <LoadingBlock rows={1} />
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
