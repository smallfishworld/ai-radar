import { ArrowRight, Activity, Cpu, Layers, Radio, Sparkles, TrendingUp } from 'lucide-react';
import type { NewsItem } from '../types';
import type { Overview } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { formatDateTime, formatNumber, relativeTime, todayLabel } from '../lib/format';
import { CategoryBars, TrendArea } from '../components/Charts';
import { CitedText } from '../components/CitedText';
import { ModelItem, RepoCard } from '../components/Cards';
import { NewsRow } from '../components/NewsRow';
import { matchesWatchlist } from '../lib/watchlist';
import { Badge, EmptyState, ErrorState, LoadingBlock, Panel, SectionHeader, Skeleton } from '../components/ui';

export function Home({
  navigate,
  onOpenItem,
  favorites,
  toggleFavorite,
  watchlist = [],
}: {
  navigate: (to: string) => void;
  onOpenItem: (item: NewsItem) => void;
  favorites: Set<string>;
  toggleFavorite: (id: string) => void;
  watchlist?: string[];
}) {
  const { t, lang, category } = useI18n();
  const { data, loading, error, reload } = useApi<Overview>('/api/overview', { pollMs: 120000 });

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-[1240px] px-4 py-8 lg:px-6">
        <Skeleton className="mb-4 h-8 w-72" />
        <Skeleton className="mb-6 h-4 w-96 max-w-full" />
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-3">
            <LoadingBlock rows={3} />
          </div>
          <LoadingBlock rows={2} />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto max-w-[640px] px-4 py-20">
        <ErrorState message={error.message} onRetry={reload} />
      </div>
    );
  }

  if (!data) return null;

  const { stats, headline, picks, digest, recentNews, repos, models, trends, report, sourceHealth } = data;
  const aiEnabled = stats.analysisMode === 'ai';
  const itemLookup = new Map([...picks, ...recentNews, ...(headline ? [headline] : [])].map((n) => [n.id, n]));
  const openById = (id: string) => {
    const found = itemLookup.get(id);
    if (found) onOpenItem(found);
  };
  const insightText = lang === 'en' && digest.insightEn ? digest.insightEn : digest.insight;
  const reportSummaryText = lang === 'en' && report.summaryEn ? report.summaryEn : report.summary;

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 grid-bg" />
        <div className="relative mx-auto max-w-[1240px] px-3.5 pb-6 pt-6 sm:px-4 sm:pb-8 sm:pt-9 lg:px-6 lg:pt-12">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
            <span className="h-1.5 w-1.5 shrink-0 animate-pulseDot rounded-full bg-[color:var(--accent)]" />
            <span>{todayLabel(lang)}</span>
            <span className="text-line">/</span>
            <span>{aiEnabled ? t('mode.ai') : t('mode.aggregate')}</span>
            {data.updatedAt && (
              <>
                <span className="text-line">/</span>
                <span className="num">{t('common.updatedShort')} {relativeTime(data.updatedAt, lang)}</span>
              </>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-5 sm:gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-[22px] font-semibold tracking-[-0.035em] text-ink sm:text-[26px] lg:text-[34px]">
                {t('home.overview')}
              </h1>
              <p className="mt-2 max-w-[560px] text-[12.5px] leading-relaxed text-muted sm:mt-2.5 sm:text-[13px]">
                {digest.coverage.itemCount > 0
                  ? `${t('home.coverage')}: ${digest.coverage.itemCount} ${t('common.items')} · ${digest.coverage.sourceCount} ${t('home.stats.sources')} · ${t('mode.heuristic')}`
                  : t('common.emptyHint')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:shrink-0">
              <Stat label={t('home.stats.total')} value={formatNumber(stats.total)} icon={<Layers size={12} />} />
              <Stat label={t('home.stats.last24h')} value={formatNumber(stats.last24h)} icon={<Activity size={12} />} />
              <Stat
                label={t('home.stats.sources')}
                value={`${stats.sourcesOk}/${stats.sourcesTotal}`}
                icon={<Radio size={12} />}
              />
              <Stat
                label={t('home.stats.mode')}
                value={aiEnabled ? 'AI' : 'RULES'}
                icon={<Sparkles size={12} />}
                tone={aiEnabled ? 'accent' : 'default'}
              />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] px-3.5 py-5 sm:px-4 sm:py-7 lg:px-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Left column */}
          <div className="min-w-0 space-y-6 sm:space-y-8">
            {/* Headline */}
            {headline ? (
              <section>
                <SectionHeader title={t('home.headline')} />
                <button
                  onClick={() => onOpenItem(headline)}
                  className="panel group relative w-full overflow-hidden p-4 text-left transition hover:border-line-strong sm:p-5 lg:p-6"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint">
                    <Badge tone="accent">{category(headline.category)}</Badge>
                    <span>{headline.source}</span>
                    <span>·</span>
                    <span>{relativeTime(headline.publishedAt, lang)}</span>
                  </div>
                  <h2 className="mt-2.5 text-[17.5px] font-semibold leading-[1.42] tracking-[-0.02em] text-ink sm:mt-3 sm:text-[20px] lg:text-[23px]">
                    {lang === 'en' ? headline.title : (headline.titleZh ?? headline.title)}
                  </h2>
                  <p className="mt-2 line-clamp-3 max-w-[780px] text-[12.5px] leading-[1.75] text-muted sm:mt-2.5 sm:text-[13px] sm:leading-[1.8]">
                    {lang === 'en' && headline.summaryEn ? headline.summaryEn : headline.summary}
                  </p>
                  <div className="mt-3.5 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-4">
                    <div className="flex items-center gap-1.5">
                      <ScorePill label={t('common.importance')} value={headline.importance} />
                      <ScorePill label={t('common.heat')} value={headline.heat} />
                    </div>
                    <span className="ml-auto inline-flex items-center gap-1 text-[12px] text-muted transition group-hover:text-[color:var(--accent)]">
                      {t('home.readMore')} <ArrowRight size={13} />
                    </span>
                  </div>
                </button>
              </section>
            ) : null}

            {/* Picks */}
            <section>
              <SectionHeader
                title={t('home.picks')}
                subtitle={t('home.picksSub')}
                action={
                  <button onClick={() => navigate('/feed')} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink">
                    {t('common.viewAll')} <ArrowRight size={12} />
                  </button>
                }
              />
              {picks.length === 0 ? (
                <EmptyState />
              ) : (
                <div className="space-y-2.5">
                  {picks.map((item, index) => (
                    <NewsRow
                      key={item.id}
                      item={item}
                      index={index + 1}
                      onOpen={onOpenItem}
                      favorited={favorites.has(item.id)}
                      onToggleFavorite={toggleFavorite}
                      matchedKeywords={matchesWatchlist(item, watchlist)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Repos */}
            <section>
              <SectionHeader
                title={t('home.repos')}
                subtitle={t('home.reposSub')}
                action={
                  <button onClick={() => navigate('/repos')} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink">
                    {t('common.viewAll')} <ArrowRight size={12} />
                  </button>
                }
              />
              <div className="grid gap-3 sm:grid-cols-2">
                {repos.map((repo) => (
                  <RepoCard key={repo.id} repo={repo} compact />
                ))}
              </div>
            </section>

            {/* Trends */}
            <section className="grid gap-4 md:grid-cols-2">
              <Panel className="p-4">
                <SectionHeader title={t('trends.byDay')} subtitle={t('trends.byDaySub')} className="mb-2" />
                <TrendArea data={trends.byDay} height={168} />
              </Panel>
              <Panel className="p-4">
                <SectionHeader title={t('home.trends')} subtitle={t('home.trendsSub')} className="mb-2" />
                <CategoryBars data={trends.byCategory.slice(0, 6)} height={168} />
              </Panel>
            </section>

            {/* Weekly report */}
            <section>
              <SectionHeader title={t('home.report')} subtitle={report.coverageNote} />
              <Panel className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{report.mode === 'ai' ? t('mode.ai') : t('mode.heuristic')}</Badge>
                  <span className="text-[11.5px] text-faint">{report.weekKey}</span>
                </div>
                <CitedText
                  text={reportSummaryText}
                  basis={report.basis}
                  onSelectId={openById}
                  className="mt-3 text-[13px] leading-[1.8] text-ink/90"
                />
                <ul className="mt-3 space-y-2">
                  {report.bullets.map((b) => (
                    <li key={b} className="flex gap-2 text-[12.5px] leading-relaxed text-muted">
                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:var(--accent)]/70" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            </section>
          </div>

          {/* Right column */}
          <aside className="space-y-4 lg:sticky lg:top-[72px] lg:self-start">
            <Panel className="p-4">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                <Sparkles size={12} /> {t('home.insight')}
              </div>
              <CitedText
                text={insightText}
                basis={digest.basis}
                onSelectId={openById}
                className="prose-cn text-[12.5px] leading-[1.8] text-ink/90"
              />
              <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11px] text-faint">
                <span>{digest.mode === 'ai' ? t('mode.ai') : t('mode.heuristic')}</span>
                <span className="num">
                  {digest.coverage.itemCount} {t('common.items')}
                </span>
              </div>
              {!aiEnabled && (
                <p className="mt-2.5 rounded-lg bg-elevated px-2.5 py-2 text-[11px] leading-relaxed text-faint">
                  {t('mode.aggregateHint')}
                </p>
              )}
            </Panel>

            <Panel className="p-4">
              <SectionHeader title={t('trends.keywords')} className="mb-2" />
              <div className="flex flex-wrap gap-1.5">
                {trends.tags.slice(0, 10).map((tag) => (
                  <button
                    key={tag.tag}
                    onClick={() => navigate('/trends')}
                    className="chip"
                    title={`${tag.count}`}
                  >
                    {tag.tag}
                    <span className="num text-faint">{tag.count}</span>
                  </button>
                ))}
              </div>
            </Panel>

            <Panel className="p-4">
              <SectionHeader title={t('home.models')} subtitle={t('home.modelsSub')} className="mb-1" />
              <div className="-mx-2">
                {models.slice(0, 5).map((model) => (
                  <ModelItem key={model.id} model={model} />
                ))}
              </div>
            </Panel>

            <Panel className="p-4">
              <SectionHeader title={t('home.sources')} className="mb-2.5" />
              <ul className="space-y-2">
                {sourceHealth.slice(0, 8).map((source) => (
                  <li key={source.id} className="flex items-center gap-2 text-[11.5px]">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        source.status === 'ok'
                          ? 'bg-[color:var(--accent)]'
                          : source.status === 'degraded'
                            ? 'bg-[color:var(--amber)]'
                            : source.status === 'error'
                              ? 'bg-[color:var(--danger)]'
                              : 'bg-[color:var(--faint)]'
                      }`}
                    />
                    <span className="truncate text-muted">{source.name}</span>
                    <span className="ml-auto num shrink-0 text-faint">
                      {source.itemsLastRun > 0 ? `+${source.itemsLastRun}` : '—'}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 space-y-0.5 border-t border-line pt-2 text-[10.5px] text-faint">
                <div>
                  {t('home.lastRun')}: {data.lastRunAt ? relativeTime(data.lastRunAt, lang) : t('home.never')}
                </div>
                <div title={t('home.daily', { hour: String(data.schedule.hour).padStart(2, '0') })}>
                  {t('home.nextRun')}: {formatDateTime(data.schedule.nextRunAt, lang)}
                </div>
              </div>
            </Panel>
          </aside>
        </div>

        {/* Latest feed strip */}
        <section className="mt-10">
          <SectionHeader
            title={t('home.latest')}
            subtitle={t('home.latestSub')}
            action={
              <button onClick={() => navigate('/feed')} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink">
                {t('common.viewAll')} <ArrowRight size={12} />
              </button>
            }
          />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {recentNews.map((item) => (
              <button
                key={item.id}
                onClick={() => onOpenItem(item)}
                className="panel panel-hover flex flex-col gap-2 p-4 text-left"
              >
                <div className="flex items-center gap-1.5 text-[10.5px] text-faint">
                  <span className="text-[color:var(--accent)]/90">{category(item.category)}</span>
                  <span>·</span>
                  <span className="truncate">{item.source}</span>
                </div>
                <h3 className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">{lang === 'en' ? item.title : (item.titleZh ?? item.title)}</h3>
                <div className="mt-auto flex items-center justify-between pt-1 text-[10.5px] text-faint">
                  <span>{relativeTime(item.publishedAt, lang)}</span>
                  <span className="num">{item.importance}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon: React.ReactNode; tone?: 'accent' | 'default' }) {
  return (
    <div className="panel px-3 py-2.5">
      <div className="flex items-center gap-1 text-[10.5px] text-faint">
        {icon}
        {label}
      </div>
      <div className={`num mt-1 text-[17px] font-semibold tracking-tight ${tone === 'accent' ? 'text-[color:var(--accent)]' : 'text-ink'}`}>
        {value}
      </div>
    </div>
  );
}

function ScorePill({ label, value }: { label: string; value: number }) {
  return (
    <span className="num inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] text-muted">
      {label}
      <span className="text-ink">{value}</span>
    </span>
  );
}
