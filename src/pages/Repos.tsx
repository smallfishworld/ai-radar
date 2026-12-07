import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Repo } from '../types';
import { useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { RepoCard } from '../components/Cards';
import { ChipButton, EmptyState, ErrorState, LoadingBlock } from '../components/ui';

interface ReposResponse {
  window: string;
  items: Repo[];
  languages: string[];
}

export function Repos() {
  const { t } = useI18n();
  const [win, setWin] = useState('popular');
  const [language, setLanguage] = useState('');
  const [q, setQ] = useState('');

  const path = useMemo(() => {
    const params = new URLSearchParams({ window: win });
    if (language) params.set('language', language);
    if (q.trim()) params.set('q', q.trim());
    return `/api/repos?${params.toString()}`;
  }, [win, language, q]);

  const { data, loading, error, reload } = useApi<ReposResponse>(path);

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 lg:px-6">
      <header className="mb-5">
        <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink">{t('repos.title')}</h1>
        <p className="mt-1.5 text-[12.5px] text-muted">{t('repos.subtitle')}</p>
      </header>

      <div className="panel mb-5 p-3">
        <div className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3">
          <Search size={14} className="text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('repos.searchPlaceholder')}
            className="h-9 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-faint"
          />
          {q && (
            <button onClick={() => setQ('')} className="text-[11px] text-faint hover:text-ink">
              {t('common.close')}
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {[
            ['popular', t('repos.window.popular')],
            ['active', t('repos.window.active')],
            ['emerging', t('repos.window.emerging')],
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
            {(data?.languages ?? []).slice(0, 7).map((lang) => (
              <ChipButton
                key={lang}
                active={language === lang}
                onClick={() => setLanguage(language === lang ? '' : lang)}
              >
                {lang}
              </ChipButton>
            ))}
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
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data!.items.map((repo) => (
            <RepoCard key={repo.id} repo={repo} />
          ))}
        </div>
      )}
    </div>
  );
}
