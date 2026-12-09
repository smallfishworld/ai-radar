import { useEffect, useState } from 'react';
import type { NewsItem } from './types';
import { fetchApi, staticUrl } from './lib/api';
import { useFavorites } from './lib/favorites';
import { useI18n } from './lib/i18n';
import { useRoute } from './lib/router';
import { useWatchlist } from './lib/watchlist';
import { TopBar } from './components/TopBar';
import { SearchPalette } from './components/SearchPalette';
import { NewsDetail } from './components/NewsDetail';
import { RadarLogo } from './components/Logo';
import { Home } from './pages/Home';
import { Feed } from './pages/Feed';
import { Repos } from './pages/Repos';
import { Models } from './pages/Models';
import { Tools } from './pages/Tools';
import { Trends } from './pages/Trends';
import { Archive } from './pages/Archive';
import { Saved } from './pages/Saved';
import { Settings } from './pages/Settings';

export default function App() {
  const { path, navigate } = useRoute();
  const { favorites, toggle, clear: clearFavorites } = useFavorites();
  const { keywords: watchlist, add: addWatch, remove: removeWatch } = useWatchlist();
  const { t } = useI18n();
  const [searchOpen, setSearchOpen] = useState(false);
  const [active, setActive] = useState<NewsItem | null>(null);
  const [related, setRelated] = useState<NewsItem[]>([]);
  const [feedQuery, setFeedQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function openItem(item: NewsItem) {
    setActive(item);
    setRelated([]);
    fetchApi<{ item: NewsItem; related: NewsItem[] }>(`/api/news/${item.id}`)
      .then((res) => setRelated(res.related))
      .catch(() => undefined);
  }

  const pages: Record<string, JSX.Element> = {
    '/': (
      <Home
        navigate={navigate}
        onOpenItem={openItem}
        favorites={favorites}
        toggleFavorite={toggle}
        watchlist={watchlist}
      />
    ),
    '/feed': (
      <Feed
        onOpenItem={openItem}
        favorites={favorites}
        toggleFavorite={toggle}
        watchlist={watchlist}
        onAddWatch={addWatch}
        onRemoveWatch={removeWatch}
        initialQuery={feedQuery}
      />
    ),
    '/repos': <Repos />,
    '/models': <Models />,
    '/tools': <Tools />,
    '/trends': <Trends />,
    '/archive': <Archive onOpenItem={openItem} favorites={favorites} toggleFavorite={toggle} />,
    '/saved': (
      <Saved
        onOpenItem={openItem}
        favorites={favorites}
        toggleFavorite={toggle}
        clearFavorites={clearFavorites}
      />
    ),
    '/settings': <Settings />,
  };

  return (
    <div className="flex min-h-full flex-col">
      <TopBar
        path={path}
        navigate={navigate}
        onSearch={() => setSearchOpen(true)}
        savedCount={favorites.size}
      />

      <main className="flex-1">{pages[path] ?? pages['/']}</main>

      <footer className="mt-10 border-t border-line sm:mt-12">
        <div className="safe-bottom mx-auto flex max-w-[1240px] flex-col gap-4 px-3.5 py-6 sm:px-4 sm:py-8 lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <div className="flex items-center gap-2.5">
            <RadarLogo size={22} animated={false} />
            <div>
              <p className="text-[12px] font-medium text-ink">AI Radar · {t('footer.slogan')}</p>
              <p className="mt-0.5 text-[11px] text-faint">{t('footer.built')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-faint">
            <span>{t('footer.disclaimer')}</span>
            <a href={staticUrl('feed.xml')} target="_blank" rel="noreferrer" className="link-underline text-muted hover:text-ink">
              RSS
            </a>
            <a href={staticUrl('llms.txt')} target="_blank" rel="noreferrer" className="link-underline text-muted hover:text-ink">
              llms.txt
            </a>
            <a href={staticUrl('data/latest.json')} target="_blank" rel="noreferrer" className="link-underline text-muted hover:text-ink">
              {t('footer.export')}
            </a>
            <button onClick={() => navigate('/settings')} className="link-underline text-muted hover:text-ink">
              {t('home.sources')}
            </button>
          </div>
        </div>
      </footer>

      <SearchPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenItem={(item) => {
          setFeedQuery(item.title.slice(0, 40));
          openItem(item);
        }}
      />

      <NewsDetail
        item={active}
        related={related}
        onClose={() => setActive(null)}
        favorited={active ? favorites.has(active.id) : false}
        onToggleFavorite={toggle}
      />
    </div>
  );
}
