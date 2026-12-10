import { Bookmark, Github, Languages, Moon, Rss, Search, Settings2, Sun } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { LogoWordmark } from './Logo';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import { staticUrl } from '../lib/api';
import { cn } from './ui';

const NAV = [
  { path: '/', key: 'nav.today' },
  { path: '/feed', key: 'nav.feed' },
  { path: '/repos', key: 'nav.repos' },
  { path: '/models', key: 'nav.models' },
  { path: '/tools', key: 'nav.tools' },
  { path: '/trends', key: 'nav.trends' },
  { path: '/archive', key: 'nav.archive' },
  { path: '/saved', key: 'nav.saved' },
];

export function TopBar({
  path,
  navigate,
  onSearch,
  savedCount = 0,
}: {
  path: string;
  navigate: (to: string) => void;
  onSearch: () => void;
  savedCount?: number;
}) {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const activeMobileTab = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeMobileTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [path, lang]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[color:var(--bg)]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[52px] max-w-[1240px] items-center gap-2 px-3.5 sm:h-14 sm:gap-3 sm:px-4 lg:px-6">
        <button onClick={() => navigate('/')} className="shrink-0" aria-label="AI Radar">
          <LogoWordmark />
        </button>

        <nav className="ml-2 hidden items-center gap-0.5 lg:flex" aria-label="Main navigation">
          {NAV.map((item) => (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              aria-current={path === item.path ? 'page' : undefined}
              className={cn('nav-link gap-1', path === item.path && 'nav-link-active')}
            >
              {item.path === '/saved' && <Bookmark size={12} />}
              <span>{t(item.key)}</span>
              {item.path === '/saved' && savedCount > 0 && (
                <span className="num rounded bg-elevated px-1 text-[10px] text-faint">{savedCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <button
            onClick={onSearch}
            className="hidden h-8 items-center gap-2 rounded-lg border border-line px-2.5 text-[12px] text-muted transition hover:border-line-strong hover:text-ink sm:flex"
          >
            <Search size={13} />
            <span>{t('common.search')}</span>
            <kbd className="ml-2 rounded border border-line px-1 py-[1px] text-[10px] text-faint">⌘K</kbd>
          </button>
          <button
            onClick={onSearch}
            className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-elevated hover:text-ink sm:hidden"
            aria-label={t('common.search')}
          >
            <Search size={16} />
          </button>
          <a
            href={staticUrl('feed.xml')}
            target="_blank"
            rel="noreferrer noopener"
            className="hidden h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink sm:grid"
            title="RSS Feed (feed.xml)"
            aria-label="RSS Feed"
          >
            <Rss size={15} />
          </a>
          <button
            onClick={() => navigate('/settings')}
            className={cn(
              'grid h-11 w-11 place-items-center rounded-lg transition hover:bg-elevated hover:text-ink sm:h-8 sm:w-8',
              path === '/settings' ? 'bg-elevated text-[color:var(--accent)]' : 'text-muted',
            )}
            title={t('nav.settings')}
            aria-label={t('nav.settings')}
          >
            <Settings2 size={16} className="sm:h-[15px] sm:w-[15px]" />
          </button>
          <button
            onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
            className="grid h-11 w-11 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink sm:h-8 sm:w-8"
            title={t('common.lang')}
            aria-label={t('common.lang')}
          >
            <Languages size={16} className="sm:h-[15px] sm:w-[15px]" />
          </button>
          <button
            onClick={toggle}
            className="grid h-11 w-11 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink sm:h-8 sm:w-8"
            title={t('common.theme')}
            aria-label={t('common.theme')}
          >
            {theme === 'dark' ? <Sun size={16} className="sm:h-[15px] sm:w-[15px]" /> : <Moon size={16} className="sm:h-[15px] sm:w-[15px]" />}
          </button>
          <a
            href="https://github.com/smallfishworld/ai-radar"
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

      <nav className="border-t border-line lg:hidden" aria-label="Mobile navigation">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto scroll-px-3.5 px-3.5 py-0.5">
          {NAV.map((item) => (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              ref={path === item.path ? activeMobileTab : undefined}
              aria-current={path === item.path ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[12.5px] leading-none transition',
                path === item.path
                  ? 'border-[color:var(--accent)]/40 bg-[color:var(--accent-dim)] font-medium text-ink'
                  : 'border-transparent text-muted active:bg-elevated',
              )}
            >
              {item.path === '/saved' && <Bookmark size={11} />}
              <span>{t(item.key)}</span>
              {item.path === '/saved' && savedCount > 0 && (
                <span className="num rounded bg-elevated px-1 py-0.5 text-[10px] text-faint">{savedCount}</span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </header>
  );
}
