import { Info, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ToolInfo } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { ToolCard } from '../components/Cards';
import { ChipButton, EmptyState, ErrorState, LoadingBlock } from '../components/ui';

interface ToolsResponse {
  items: ToolInfo[];
  categories: string[];
}

export function Tools() {
  const { t, toolCategory } = useI18n();
  const [category, setCategory] = useState('');
  const [deployment, setDeployment] = useState('');
  const [open, setOpen] = useState('');
  const [q, setQ] = useState('');

  const path = useMemo(() => {
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (deployment) params.set('deployment', deployment);
    if (open) params.set('openSource', open);
    if (q.trim()) params.set('q', q.trim());
    const qs = params.toString();
    return `/api/tools${qs ? `?${qs}` : ''}`;
  }, [category, deployment, open, q]);

  const { data, loading, error, reload } = useApi<ToolsResponse>(path);

  return (
    <div className="mx-auto max-w-[1240px] px-3.5 py-6 sm:px-4 sm:py-8 lg:px-6">
      <header className="mb-4 sm:mb-5">
        <h1 className="text-[21px] font-semibold tracking-[-0.03em] text-ink sm:text-[24px]">{t('tools.title')}</h1>
        <p className="mt-1.5 text-[12.5px] text-muted">{t('tools.subtitle')}</p>
      </header>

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

        <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <span className="mr-1 shrink-0 text-[11px] text-faint">{t('tools.category')}</span>
          <ChipButton active={category === ''} onClick={() => setCategory('')}>
            {t('common.all')}
          </ChipButton>
          {(data?.categories ?? []).map((c) => (
            <ChipButton key={c} active={category === c} onClick={() => setCategory(category === c ? '' : c)}>
              {toolCategory(c)}
            </ChipButton>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="shrink-0 text-[11px] text-faint">{t('tools.deployment')}</span>
            {[
              ['cloud', t('tools.deployment.cloud')],
              ['local', t('tools.deployment.local')],
              ['hybrid', t('tools.deployment.hybrid')],
            ].map(([value, label]) => (
              <ChipButton key={value} active={deployment === value} onClick={() => setDeployment(deployment === value ? '' : value)}>
                {label}
              </ChipButton>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="shrink-0 text-[11px] text-faint">{t('tools.openSource')}</span>
            <ChipButton active={open === 'true'} onClick={() => setOpen(open === 'true' ? '' : 'true')}>
              {t('tools.openSourceYes')}
            </ChipButton>
            <ChipButton active={open === 'false'} onClick={() => setOpen(open === 'false' ? '' : 'false')}>
              {t('tools.openSourceNo')}
            </ChipButton>
          </div>
        </div>
      </div>

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={4} />
      ) : (data?.items.length ?? 0) === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="mb-3 text-[11.5px] text-faint">{data!.items.length} {t('common.items')}</div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data!.items.map((tool) => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
          <div className="mt-6 flex items-start gap-2 rounded-xl border border-line bg-elevated/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted">
            <Info size={13} className="mt-0.5 shrink-0 text-faint" />
            <span>工具库为人工维护的精选目录（data/catalog.json），链接均指向官方站点，可随项目持续扩充。</span>
          </div>
        </>
      )}
    </div>
  );
}
