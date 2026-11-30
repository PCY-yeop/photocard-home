import type { Backend } from './backend';
import { BackendError } from './backend';
import { demoBackend } from './demoBackend';
import { createSupabaseBackend } from './supabaseBackend';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

const unconfigured = new Proxy({ mode: 'unconfigured' } as Backend, {
  get(target, prop) {
    if (prop === 'mode') return target.mode;
    if (prop === 'onAuthChange') return () => () => undefined;
    if (prop === 'getSession') return async () => null;
    return async () => {
      throw new BackendError('서비스 연결 설정이 아직 끝나지 않았어요.');
    };
  },
});

/** Supabase when keys are set; demo data only in `npm run dev` without keys; otherwise an error-only backend. */
export const backend: Backend = url && key ? createSupabaseBackend(url, key) : import.meta.env.DEV ? demoBackend : unconfigured;
