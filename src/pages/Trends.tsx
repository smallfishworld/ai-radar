import { Info, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import type { Trends as TrendsData } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { formatDate } from '../lib/format';
import { CategoryBars, GrowthList, TagBars, TrendArea } from '../components/Charts';
import { ChipButton, EmptyState, ErrorState, LoadingBlock, Panel, SectionHeader } from '../components/ui';

export function Trends() {
  const { t, lang } = useI18n();
  const [days, setDays] = useState(7);
  const { data, loading, error, reload } = useApi<TrendsData>(`/api/trends?days=${days}`);

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 lg:px-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink">{t('trends.title')}</h1>
          <p className="mt-1.5 text-[12.5px] text-muted">{t('trends.subtitle')}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <ChipButton active={days === 7} onClick={() => setDays(7)}>
            {t('trends.range7')}
          </ChipButton>
          <ChipButton active={days === 30} onClick={() => setDays(30)}>
            {t('trends.range30')}
          </ChipButton>
        </div>
      </header>

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={4} />
      ) : !data || data.coverage.items === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-4">
          <Panel className="p-4 lg:p-5">
            <SectionHeader
              title={t('trends.byDay')}
              subtitle={t('trends.byDaySub')}
              action={
                <span className="text-[11px] text-faint">
                  {t('trends.coverageLine', {
                    items: data.coverage.items,
                    sources: data.coverage.sources,
                    from: data.coverage.from ? formatDate(data.coverage.from, lang) : '—',
                  })}
                </span>
              }
            />
            <TrendArea data={data.byDay} height={220} />
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel className="p-4 lg:p-5">
              <SectionHeader title={t('trends.byCategory')} />
              <CategoryBars data={data.byCategory} height={Math.max(180, data.byCategory.length * 26)} />
            </Panel>
            <Panel className="p-4 lg:p-5">
              <SectionHeader title={t('trends.keywords')} />
              <TagBars data={data.tags.slice(0, 10)} height={240} />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel className="p-4 lg:p-5">
              <SectionHeader title={t('trends.vendors')} />
              {data.vendors.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-faint">{t('common.empty')}</p>
              ) : (
                <ul className="space-y-2.5">
                  {data.vendors.map((v) => {
                    const max = Math.max(...data.vendors.map((x) => x.count), 1);
                    return (
                      <li key={v.vendor}>
                        <div className="mb-1 flex items-center justify-between text-[11.5px]">
                          <span className="text-muted">{v.vendor}</span>
                          <span className="num text-faint">{v.count}</span>
                        </div>
                        <div className="h-1 overflow-hidden rounded-full bg-elevated">
                          <div className="h-full rounded-full bg-[color:var(--accent)]/60" style={{ width: `${(v.count / max) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel className="p-4 lg:p-5">
              <SectionHeader title={t('trends.shift')} subtitle={t('trends.shiftSub')} />
              <ul className="space-y-2">
                {data.shift.map((s) => (
                  <li key={s.key} className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-muted">{s.label}</span>
                    <span className="num flex items-center gap-2 text-[11px]">
                      <span className="text-faint">{s.earlier}</span>
                      <span className="text-line">→</span>
                      <span className="text-ink">{s.recent}</span>
                      <span className={s.delta > 0 ? 'text-[color:var(--accent)]' : s.delta < 0 ? 'text-[color:var(--danger)]' : 'text-faint'}>
                        {s.delta > 0 ? '+' : ''}
                        {s.delta}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel className="p-4 lg:p-5">
              <SectionHeader title={t('trends.emerging')} />
              {data.emerging.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-faint">{t('trends.emergingEmpty')}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.emerging.map((e) => (
                    <span key={e.tag} className="chip chip-active">
                      <TrendingUp size={11} /> {e.tag}
                      <span className="num text-faint">{e.count}</span>
                    </span>
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <Panel className="p-4 lg:p-5">
            <SectionHeader title={t('trends.repos')} subtitle={t('trends.growthUnavailable')} />
            {data.repos.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-faint">{t('trends.growthUnavailable')}</p>
            ) : (
              <div className="grid gap-x-8 gap-y-1 md:grid-cols-2">
                <GrowthList data={data.repos.slice(0, 4)} />
                <GrowthList data={data.repos.slice(4, 8)} />
              </div>
            )}
          </Panel>

          <div className="flex items-start gap-2 rounded-xl border border-line bg-elevated/50 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
            <Info size={13} className="mt-0.5 shrink-0 text-faint" />
            <span>
              {t('trends.basedOn')}：{t('trends.coverage')} {data.coverage.items} {t('trends.count')} · {data.coverage.sources}{' '}
              {t('home.stats.sources')} · {data.coverage.from ? formatDate(data.coverage.from, lang) : '—'} → {formatDate(data.coverage.to, lang)}。
              所有指标均由已入库数据统计得出，规则模式不做语义推断。
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
