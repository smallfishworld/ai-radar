import { Info } from 'lucide-react';
import { useState } from 'react';
import type { Repo } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { RepoCard } from '../components/Cards';
import { ChipButton, EmptyState, ErrorState, LoadingBlock } from '../components/ui';

interface ReposResponse {
  window: string;
  growthAvailable: boolean;
  items: Repo[];
  languages: string[];
}

export function Repos() {
  const { t } = useI18n();
  const [win, setWin] = useState('week');
  const [language, setLanguage] = useState('');
  const params = new URLSearchParams({ window: win });
  if (language) params.set('language', language);
  const { data, loading, error, reload } = useApi<ReposResponse>(`/api/repos?${params.toString()}`);

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 lg:px-6">
      <header className="mb-5">
        <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink">{t('repos.title')}</h1>
        <p className="mt-1.5 text-[12.5px] text-muted">{t('repos.subtitle')}</p>
      </header>

      <div className="mb-5 flex flex-wrap items-center gap-1.5">
        {[
          ['today', t('repos.window.today')],
          ['week', t('repos.window.week')],
          ['emerging', t('repos.window.emerging')],
          ['growing', t('repos.window.growing')],
        ].map(([value, label]) => (
          <ChipButton key={value} active={win === value} onClick={() => setWin(value)}>
            {label}
          </ChipButton>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-faint">{t('repos.filterLanguage')}</span>
          <ChipButton active={language === ''} onClick={() => setLanguage('')}>
            {t('common.all')}
          </ChipButton>
          {(data?.languages ?? []).slice(0, 6).map((lang) => (
            <ChipButton key={lang} active={language === lang} onClick={() => setLanguage(language === lang ? '' : lang)}>
              {lang}
            </ChipButton>
          ))}
        </div>
      </div>

      {data && !data.growthAvailable && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-line bg-elevated/60 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">
          <Info size={13} className="mt-0.5 shrink-0 text-faint" />
          <span>{t('repos.noSnapshots')}</span>
        </div>
      )}

      {error && !data ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingBlock rows={4} />
      ) : (data?.items.length ?? 0) === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data!.items.map((repo) => (
            <RepoCard key={repo.id} repo={repo} />
          ))}
        </div>
      )}

      {data && data.items.length > 0 && (
        <p className="mt-6 text-[11px] leading-relaxed text-faint">
          {t('repos.discovered')} / {t('repos.updatedAt')} 均来自 GitHub 官方 API；增长数据由站点定时保存快照计算，快照不足时显示为未知。
        </p>
      )}
    </div>
  );
}
