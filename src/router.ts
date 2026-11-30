// Minimal hash router so the prototype works from any static host without server rewrites.
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'list'; query: string; saleType: string; region: string }
  | { name: 'site'; id: string }
  | { name: 'studio' }
  | { name: 'studioNew' }
  | { name: 'studioEdit'; id: string }
  | { name: 'notFound' };

export function parseHash(hash: string): Route {
  const [path, qs = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs);
  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'sites' && parts.length === 1)
    return { name: 'list', query: params.get('q') ?? '', saleType: params.get('type') ?? '', region: params.get('region') ?? '' };
  if (parts[0] === 'sites' && parts[1]) return { name: 'site', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'studio') {
    if (parts.length === 1) return { name: 'studio' };
    if (parts[1] === 'new') return { name: 'studioNew' };
    if (parts[2] === 'edit') return { name: 'studioEdit', id: decodeURIComponent(parts[1]) };
  }
  return { name: 'notFound' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function navigate(to: string) {
  window.location.hash = to;
}

export function listHref(q: { query?: string; saleType?: string; region?: string }) {
  const p = new URLSearchParams();
  if (q.query) p.set('q', q.query);
  if (q.saleType) p.set('type', q.saleType);
  if (q.region) p.set('region', q.region);
  const s = p.toString();
  return `#/sites${s ? `?${s}` : ''}`;
}
