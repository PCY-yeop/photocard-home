import { useCallback, useEffect, useState } from 'react';
import type { Site, SiteSettings } from '../types';
import { repo } from './repository';
import { seedSettings } from './seed';

/** Loads data from the repository and re-loads when `reload()` is called. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    load().then((d) => {
      if (alive) {
        setData(d);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, reload };
}

export function usePublishedSites() {
  return useAsync<Site[]>(() => repo.listPublishedSites(), []);
}

export function useSettings(): SiteSettings {
  const { data } = useAsync(() => repo.getSettings(), []);
  return data ?? seedSettings;
}
