import { useEffect, useState } from 'react';
import type { NewsItem } from './types';
import { fetchApi } from './lib/api';
import { useFavorites } from './lib/favorites';
import { useI18n } from './lib/i18n';
import { useRoute } from './lib/router';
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

export default function App() {
  const { path, navigate } = useRoute();
  const { favorites, toggle } = useFavorites();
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

  const pages = {
    '/': <Home navigate={navigate} onOpenItem={openItem} favorites={favorites} toggleFavorite={toggle} />,
    '/feed': (
      <Feed
        onOpenItem={openItem}
        favorites={favorites}
        toggleFavorite={toggle}
        initialQuery={feedQuery}
      />
    ),
    '/repos': <Repos />,
    '/models': <Models />,
    '/tools': <Tools />,
    '/trends': <Trends />,
    '/archive': <Archive onOpenItem={openItem} favorites={favorites} toggleFavorite={toggle} />,
  } as Record<string, JSX.Element>;

  return (
    <div className="flex min-h-full flex-col">
      <TopBar
        path={path}
        navigate={navigate}
        onSearch={() => setSearchOpen(true)}
        onRefreshed={() => window.location.reload()}
      />

      <main className="flex-1">{pages[path] ?? pages['/']}</main>

      <footer className="mt-12 border-t border-line">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-4 py-8 lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <div className="flex items-center gap-2.5">
            <RadarLogo size={22} animated={false} />
            <div>
              <p className="text-[12px] font-medium text-ink">AI Radar · {t('footer.slogan')}</p>
              <p className="mt-0.5 text-[11px] text-faint">{t('footer.built')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-faint">
            <span>{t('footer.disclaimer')}</span>
            <a href="/api/export" className="link-underline text-muted hover:text-ink">
              {t('footer.export')}
            </a>
            <a href="/api/sources" target="_blank" rel="noreferrer" className="link-underline text-muted hover:text-ink">
              {t('home.sources')}
            </a>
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
