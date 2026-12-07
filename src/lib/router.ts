import { useCallback, useEffect, useState } from 'react';

export const ROUTES = [
  '/',
  '/feed',
  '/repos',
  '/models',
  '/tools',
  '/trends',
  '/archive',
  '/saved',
  '/settings',
] as const;

function parseHashPath(): string {
  const raw = window.location.hash.replace(/^#/, '');
  const pathname = raw.split('?')[0] || '/';
  if (pathname === '' || pathname === '/') return '/';
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return (ROUTES as readonly string[]).includes(normalized) ? normalized : '/';
}

export function useRoute(): { path: string; navigate: (to: string) => void } {
  const [path, setPath] = useState<string>(parseHashPath);

  useEffect(() => {
    const onHash = () => setPath(parseHashPath());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((to: string) => {
    const normalized = to.startsWith('/') ? to : `/${to}`;
    const targetHash = `#${normalized}`;
    if (window.location.hash === targetHash) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.location.hash = targetHash;
    setPath(normalized.split('?')[0] || '/');
    window.scrollTo({ top: 0 });
  }, []);

  return { path, navigate };
}
