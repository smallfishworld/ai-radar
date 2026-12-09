import { ArrowUpRight, Check, Info, Scale } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ModelInfo } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { formatContext, formatDate, formatPrice } from '../lib/format';
import { Badge, ChipButton, EmptyState, ErrorState, LoadingBlock, Panel, SectionHeader } from '../components/ui';

interface ModelsResponse {
  items: ModelInfo[];
  vendors: string[];
  types: string[];
  disclaimer: string;
}

export function Models() {
  const { t, lang } = useI18n();
  const [vendor, setVendor] = useState('');
  const [open, setOpen] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const { data, loading, error, reload } = useApi<ModelsResponse>('/api/models');

  const items = useMemo(() => {
    let list = data?.items ?? [];
    if (vendor) list = list.filter((m) => m.vendor === vendor);
    if (open === 'true') list = list.filter((m) => m.openSource === true);
    if (open === 'false') list = list.filter((m) => m.openSource === false);
    return list;
  }, [data, vendor, open]);

  const compare = useMemo(
    () => (data?.items ?? []).filter((m) => selected.includes(m.id)),
    [data, selected],
  );

  function toggleCompare(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? prev : [...prev, id]));
  }

  return (
    <div className="mx-auto max-w-[1240px] px-3.5 py-6 sm:px-4 sm:py-8 lg:px-6">
      <header className="mb-4 sm:mb-5">
        <h1 className="text-[21px] font-semibold tracking-[-0.03em] text-ink sm:text-[24px]">{t('models.title')}</h1>
        <p className="mt-1.5 text-[12.5px] text-muted">{t('models.subtitle')}</p>
      </header>

      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-1.5">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <span className="shrink-0 text-[11px] text-faint">{t('models.vendor')}</span>
          <ChipButton active={vendor === ''} onClick={() => setVendor('')}>
            {t('common.all')}
          </ChipButton>
          {(data?.vendors ?? []).map((v) => (
            <ChipButton key={v} active={vendor === v} onClick={() => setVendor(vendor === v ? '' : v)}>
              {v}
            </ChipButton>
          ))}
        </div>
        <div className="flex items-center gap-1.5 sm:ml-3">
          <span className="shrink-0 text-[11px] text-faint">{t('models.filterOpen')}</span>
          <ChipButton active={open === 'true'} onClick={() => setOpen(open === 'true' ? '' : 'true')}>
            {t('models.open')}
          </ChipButton>
          <ChipButton active={open === 'false'} onClick={() => setOpen(open === 'false' ? '' : 'false')}>
            {t('models.closed')}
          </ChipButton>
        </div>
      </div>

      {compare.length > 0 && (
        <Panel className="mb-6 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <Scale size={14} className="text-[color:var(--accent)]" />
            <span className="text-[12.5px] font-medium text-ink">{t('models.compare')}</span>
            <span className="text-[11px] text-faint">{t('models.compareHint')}</span>
            <button onClick={() => setSelected([])} className="ml-auto text-[11px] text-faint hover:text-ink">
              {t('common.close')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[12px]">
              <thead>
                <tr className="text-[11px] text-faint">
                  <th className="sticky left-0 bg-panel px-3.5 py-2 font-normal sm:px-4">—</th>
                  {compare.map((m) => (
                    <th key={m.id} className="px-4 py-2 font-medium text-ink">
                      {m.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <CompareRow label={t('models.release')} values={compare.map((m) => (m.releaseDate ? formatDate(m.releaseDate, lang) : t('common.unknown')))} />
                <CompareRow label={t('models.context')} values={compare.map((m) => (m.contextWindow ? formatContext(m.contextWindow) : t('common.unknown')))} />
                <CompareRow
                  label={t('models.priceIn')}
                  values={compare.map((m) => (m.priceInputPerMTok != null ? formatPrice(m.priceInputPerMTok) : t('common.unknown')))}
                />
                <CompareRow
                  label={t('models.priceOut')}
                  values={compare.map((m) => (m.priceOutputPerMTok != null ? formatPrice(m.priceOutputPerMTok) : t('common.unknown')))}
                />
                <CompareRow
                  label={t('models.openSource')}
                  values={compare.map((m) => (m.openSource == null ? t('common.unknown') : m.openSource ? t('models.open') : t('models.closed')))}
                />
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={4} />
      ) : items.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-8">
          <Panel className="overflow-hidden">
            <div className="hidden grid-cols-[minmax(180px,1.4fr)_minmax(90px,0.7fr)_100px_110px_120px_80px_40px] gap-3 border-b border-line px-4 py-2.5 text-[10.5px] uppercase tracking-[0.06em] text-faint lg:grid">
              <span>Model</span>
              <span>{t('models.release')}</span>
              <span>{t('models.context')}</span>
              <span>{t('models.priceIn')}</span>
              <span>{t('models.priceOut')}</span>
              <span>{t('models.openSource')}</span>
              <span />
            </div>
            <ul className="divide-y divide-line">
              {items.map((model) => (
                <li
                  key={model.id}
                  className="grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3 text-[12px] transition hover:bg-elevated/60 lg:grid-cols-[minmax(180px,1.4fr)_minmax(90px,0.7fr)_100px_110px_120px_80px_40px] lg:items-center"
                >
                  <div className="col-span-2 flex min-w-0 items-start gap-2.5 lg:col-span-1">
                    <button
                      onClick={() => toggleCompare(model.id)}
                      className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border transition sm:h-4 sm:w-4 ${
                        selected.includes(model.id)
                          ? 'border-[color:var(--accent)] bg-[color:var(--accent-dim)] text-[color:var(--accent)]'
                          : 'border-line-strong text-transparent hover:border-faint'
                      }`}
                      aria-label={t('models.compare')}
                    >
                      <Check size={10} />
                    </button>
                    <div className="min-w-0">
                      <a href={model.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1.5 font-medium text-ink hover:underline">
                        <span className="truncate">{model.name}</span>
                        <ArrowUpRight size={11} className="shrink-0 text-faint" />
                      </a>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-faint">
                        <span>{model.vendor}</span>
                        {model.verified ? (
                          <Badge tone="accent">{t('models.verified')}</Badge>
                        ) : model.catalogSource === 'openrouter' ? (
                          <Badge>OpenRouter Sync</Badge>
                        ) : (
                          <Badge>{t('models.unverified')}</Badge>
                        )}
                        {model.openSource && <Badge tone="accent">{t('models.open')}</Badge>}
                      </div>
                    </div>
                  </div>
                  <Cell label={t('models.release')} value={model.releaseDate ? formatDate(model.releaseDate, lang) : t('common.unknown')} />
                  <Cell label={t('models.context')} value={model.contextWindow ? formatContext(model.contextWindow) : t('common.unknown')} mono />
                  <Cell label={t('models.priceIn')} value={model.priceInputPerMTok != null ? formatPrice(model.priceInputPerMTok) : t('common.unknown')} mono />
                  <Cell label={t('models.priceOut')} value={model.priceOutputPerMTok != null ? formatPrice(model.priceOutputPerMTok) : t('common.unknown')} mono />
                  <Cell
                    label={t('models.openSource')}
                    value={model.openSource == null ? t('common.unknown') : model.openSource ? t('models.open') : t('models.closed')}
                  />
                  <span className="hidden lg:block" />
                </li>
              ))}
            </ul>
          </Panel>

          <section>
            <SectionHeader title={t('models.timeline')} />
            <div className="relative border-l border-line pl-5">
              {items
                .filter((m) => m.releaseDate)
                .slice(0, 12)
                .map((model) => (
                  <div key={model.id} className="relative pb-4">
                    <span className="absolute -left-[25px] top-[6px] h-1.5 w-1.5 rounded-full bg-[color:var(--accent)]" />
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="num text-[11px] text-faint">{model.releaseDate}</span>
                      <span className="text-[12.5px] font-medium text-ink">{model.name}</span>
                      <span className="text-[11px] text-muted">{model.vendor}</span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-faint">
                      {model.capabilities.slice(0, 3).join(' · ') || '—'}
                      {model.contextWindow ? ` · ${formatContext(model.contextWindow)} ctx` : ''}
                    </p>
                  </div>
                ))}
            </div>
          </section>

          <div className="flex items-start gap-2 rounded-xl border border-line bg-elevated/50 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
            <Info size={13} className="mt-0.5 shrink-0 text-faint" />
            <span>{data?.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Cell({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <span className="block text-[10px] text-faint lg:hidden">{label}</span>
      <span className={`block truncate ${mono ? 'num' : ''} text-ink/85`}>{value}</span>
    </div>
  );
}

function CompareRow({ label, values }: { label: string; values: string[] }) {
  return (
    <tr>
      <td className="sticky left-0 whitespace-nowrap bg-panel px-3.5 py-2 text-[11px] text-faint sm:px-4">{label}</td>
      {values.map((v, i) => (
        <td key={i} className="num px-4 py-2 text-ink/90">
          {v}
        </td>
      ))}
    </tr>
  );
}
