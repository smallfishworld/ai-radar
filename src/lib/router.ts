import { useCallback, useEffect, useState } from 'react';

export const ROUTES = ['/', '/feed', '/repos', '/models', '/tools', '/trends', '/archive'] as const;

export function useRoute(): { path: string; navigate: (to: string) => void } {
  const [path, setPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    const [pathname, search] = to.split('?');
    if (window.location.pathname === pathname && search) {
      window.history.replaceState({}, '', to);
      setPath(pathname);
      return;
    }
    if (window.location.pathname === pathname) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', to);
    setPath(pathname);
    window.scrollTo({ top: 0 });
  }, []);

  return { path, navigate };
}

export function useQueryParam(name: string): string {
  const [value, setValue] = useState(() => new URLSearchParams(window.location.search).get(name) ?? '');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setValue(params.get(name) ?? '');
  }, [name]);
  return value;
}
