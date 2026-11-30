// Small History-API router. Public URLs: /, /sites/:id, /sites/:id/request. Admin: /admin/*.
// Hosting must rewrite unknown paths to /index.html (vercel.json does; Vite dev does by default).
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'site'; id: string; typeId: string }
  | { name: 'request'; id: string; kind: 'visit' | 'consultation'; typeId: string }
  | { name: 'adminSites' }
  | { name: 'adminSiteNew' }
  | { name: 'adminSiteEdit'; id: string }
  | { name: 'adminRequests' }
  | { name: 'adminRequestNew' }
  | { name: 'adminRequest'; id: string }
  | { name: 'notFound' };

export function parseLocation(pathname: string, search: string): Route {
  const parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const q = new URLSearchParams(search);
  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'sites' && parts[1]) {
    if (parts.length === 2) return { name: 'site', id: parts[1], typeId: q.get('type') ?? '' };
    if (parts[2] === 'request' && parts.length === 3)
      return { name: 'request', id: parts[1], kind: q.get('kind') === 'consultation' ? 'consultation' : 'visit', typeId: q.get('type') ?? '' };
  }
  if (parts[0] === 'admin') {
    if (parts.length === 1) return { name: 'adminSites' };
    if (parts[1] === 'sites' && parts[2] === 'new' && parts.length === 3) return { name: 'adminSiteNew' };
    if (parts[1] === 'sites' && parts[2] && parts.length === 3) return { name: 'adminSiteEdit', id: parts[2] };
    if (parts[1] === 'requests' && parts.length === 2) return { name: 'adminRequests' };
    if (parts[1] === 'requests' && parts[2] === 'new' && parts.length === 3) return { name: 'adminRequestNew' };
    if (parts[1] === 'requests' && parts[2] && parts.length === 3) return { name: 'adminRequest', id: parts[2] };
  }
  return { name: 'notFound' };
}

const listeners = new Set<() => void>();

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (opts.replace) history.replaceState(history.state, '', to);
  else history.pushState({ inApp: true }, '', to);
  listeners.forEach((l) => l());
  if (!opts.replace) window.scrollTo(0, 0);
}

/** Goes back when there is in-app history, otherwise to `fallback`. */
export function goBack(fallback: string) {
  if (history.state?.inApp) history.back();
  else navigate(fallback);
}

export function useRoute(): Route {
  const read = () => parseLocation(window.location.pathname, window.location.search);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => setRoute(read());
    listeners.add(update);
    window.addEventListener('popstate', update);
    // Intercept same-origin <a href="/..."> clicks so pages don't reload.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest('a');
      if (!a || a.target || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return;
      e.preventDefault();
      history.pushState({ inApp: true }, '', href);
      listeners.forEach((l) => l());
      window.scrollTo(0, 0);
    };
    document.addEventListener('click', onClick);
    return () => {
      listeners.delete(update);
      window.removeEventListener('popstate', update);
      document.removeEventListener('click', onClick);
    };
  }, []);
  return route;
}
