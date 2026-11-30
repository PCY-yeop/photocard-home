import { useCallback, useEffect, useState } from 'react';
import type { AdminSession } from './backend';
import { backend } from './index';

/** Runs `load` and re-runs it on `reload()` or when deps change. Keeps the last error for the UI. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    load().then(
      (d) => {
        if (!alive) return;
        setData(d);
        setError(null);
        setLoading(false);
      },
      (e: unknown) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : '불러오기에 실패했어요.');
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

export type AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; session: AdminSession };

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    const refresh = () =>
      backend.getSession().then((s) => {
        if (alive) setState(s ? { status: 'signedIn', session: s } : { status: 'signedOut' });
      });
    refresh();
    const off = backend.onAuthChange(refresh);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return state;
}
