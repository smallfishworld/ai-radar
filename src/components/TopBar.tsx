import { Github, Languages, Loader2, Moon, RefreshCw, Search, Sun } from 'lucide-react';
import { useState } from 'react';
import { LogoWordmark } from './Logo';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import { postApi } from '../lib/api';
import { cn } from './ui';

const NAV = [
  { path: '/', key: 'nav.today' },
  { path: '/feed', key: 'nav.feed' },
  { path: '/repos', key: 'nav.repos' },
  { path: '/models', key: 'nav.models' },
  { path: '/tools', key: 'nav.tools' },
  { path: '/trends', key: 'nav.trends' },
  { path: '/archive', key: 'nav.archive' },
];

export function TopBar({
  path,
  navigate,
  onSearch,
  onRefreshed,
}: {
  path: string;
  navigate: (to: string) => void;
  onSearch: () => void;
  onRefreshed: () => void;
}) {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await postApi('/api/refresh');
      setToast(t('common.refreshStarted'));
      setTimeout(() => onRefreshed(), 4000);
    } catch {
      setToast(t('common.refreshLimited'));
    } finally {
      setRefreshing(false);
      setTimeout(() => setToast(null), 3600);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-[color:var(--bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-3 px-4 lg:px-6">
          <button onClick={() => navigate('/')} className="shrink-0" aria-label="AI Radar">
            <LogoWordmark />
          </button>

          <nav className="ml-3 hidden items-center gap-0.5 lg:flex">
            {NAV.map((item) => (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={cn('nav-link', path === item.path && 'nav-link-active')}
              >
                {t(item.key)}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={onSearch}
              className="hidden h-8 items-center gap-2 rounded-lg border border-line px-2.5 text-[12px] text-muted transition hover:border-line-strong hover:text-ink sm:flex"
            >
              <Search size={13} />
              <span>{t('common.search')}</span>
              <kbd className="ml-3 rounded border border-line px-1 py-[1px] text-[10px] text-faint">⌘K</kbd>
            </button>
            <button onClick={onSearch} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-elevated hover:text-ink sm:hidden" aria-label={t('common.search')}>
              <Search size={15} />
            </button>
            <button
              onClick={handleRefresh}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
              title={t('common.refresh')}
              aria-label={t('common.refresh')}
            >
              {refreshing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
            </button>
            <button
              onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
              title={t('common.lang')}
              aria-label={t('common.lang')}
            >
              <Languages size={15} />
            </button>
            <button
              onClick={toggle}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
              title={t('common.theme')}
              aria-label={t('common.theme')}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <a
              href="https://github.com/trending"
              target="_blank"
              rel="noreferrer noopener"
              className="ml-0.5 hidden h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink sm:grid"
              title={t('common.github')}
              aria-label={t('common.github')}
            >
              <Github size={15} />
            </a>
          </div>
        </div>

        <div className="border-t border-line lg:hidden">
          <div className="flex gap-1 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {NAV.map((item) => (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={cn(
                  'shrink-0 rounded-lg px-2.5 py-1.5 text-[12.5px] transition',
                  path === item.path ? 'bg-elevated text-ink' : 'text-muted',
                )}
              >
                {t(item.key)}
              </button>
            ))}
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-line-strong bg-panel px-4 py-2.5 text-[12.5px] text-ink shadow-soft animate-rise">
          {toast}
        </div>
      )}
    </>
  );
}
