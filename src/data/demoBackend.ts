// Demo backend for local development without Supabase keys. Data lives in this browser's localStorage.
// It mimics the RLS rules (public reads only published sites/active types; admin methods require an admin session)
// so the UI can be exercised end to end. Login: admin@demo.test / demo1234 (admin), user@demo.test / demo1234 (not admin).
import { sitePlansOf, type CustomerRequest, type RequestNotification, type Site } from '../types';
import { BackendError, newUuid, type AdminSession, type Backend } from './backend';
import { demoSites } from './demoSeed';

const KEY = 'naejipshorts:demo:v3';
const AUTH_KEY = 'naejipshorts:demo-auth';
export const DEMO_ACCOUNTS = { admin: 'admin@demo.test', user: 'user@demo.test', password: 'demo1234' };

interface Store {
  sites: Site[];
  requests: CustomerRequest[];
  notifications: Record<string, RequestNotification>;
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch {
    /* fall through to seed */
  }
  return { sites: structuredClone(demoSites), requests: [], notifications: {} };
}

function save(store: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch (e) {
    throw new BackendError('브라우저 저장 공간이 부족해요. 이미지 크기를 줄여 주세요.', { cause: e });
  }
}

const authListeners = new Set<() => void>();
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const bySort = (a: Site, b: Site) => a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt);

function session(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as AdminSession) : null;
  } catch {
    return null;
  }
}

function requireAdmin() {
  if (!session()?.isAdmin) throw new BackendError('관리자 권한이 없어요.');
}

/** Mirrors the njs_public_sites / njs_public_site_types views: active types only, prices blanked unless public. */
/** Older demo data (and the seed) may only have the legacy single image: read it as the first 단지배치도. */
function withSitePlans(site: Site): Site {
  return { ...site, sitePlans: sitePlansOf(site) };
}

function publicView(site: Site): Site {
  site = withSitePlans(site);
  const types = site.types.filter((t) => t.active).sort((a, b) => a.sortOrder - b.sortOrder);
  if (site.pricePublic) return { ...site, types };
  return { ...site, price: '', types: types.map((t) => ({ ...t, price: '' })) };
}

export const demoBackend: Backend = {
  mode: 'demo',

  async listPublicSites() {
    await wait();
    return load().sites.filter((s) => s.published).sort(bySort).map(publicView);
  },

  async getPublicSite(id) {
    await wait();
    const site = load().sites.find((s) => s.id === id && s.published);
    return site ? publicView(site) : null;
  },

  async submitRequest(req) {
    await wait(600);
    if (req.customerName.includes('오류테스트')) throw new BackendError('접수에 실패했어요. 잠시 뒤 다시 시도해 주세요.');
    const store = load();
    const site = store.sites.find((s) => s.id === req.siteId && s.published);
    if (!site) throw new BackendError('접수할 수 없는 현장이에요.');
    if (req.typeId && !site.types.some((t) => t.id === req.typeId && t.active)) throw new BackendError('선택한 타입을 찾을 수 없어요.');
    if (req.kind === 'visit' && (!req.preferredAt || new Date(req.preferredAt) <= new Date())) throw new BackendError('희망 일시를 다시 선택해 주세요.');
    const id = newUuid();
    store.requests.unshift({ ...req, id, source: 'web', status: 'new', createdAt: new Date().toISOString(), deletedAt: null, canSoftDelete: true });
    // Mirrors the njs_enqueue_visit_notification trigger: one pending SMS per new visit request.
    if (req.kind === 'visit') store.notifications[id] = { status: 'pending', attempts: 0, lastError: '', sentAt: null };
    save(store);
  },

  async getSession() {
    return session();
  },

  onAuthChange(cb) {
    authListeners.add(cb);
    return () => authListeners.delete(cb);
  },

  async signIn(email, password) {
    await wait(400);
    // Accept the ID form too: the login screen turns "admin" into admin@<site domain>.
    const local = email.trim().toLowerCase().split('@')[0];
    const e = local === 'admin' ? DEMO_ACCOUNTS.admin : local === 'user' ? DEMO_ACCOUNTS.user : email.trim().toLowerCase();
    if (password !== DEMO_ACCOUNTS.password || (e !== DEMO_ACCOUNTS.admin && e !== DEMO_ACCOUNTS.user)) throw new BackendError('아이디 또는 비밀번호가 맞지 않아요.');
    sessionStorage.setItem(AUTH_KEY, JSON.stringify({ email: e, isAdmin: e === DEMO_ACCOUNTS.admin }));
    authListeners.forEach((l) => l());
  },

  async signOut() {
    sessionStorage.removeItem(AUTH_KEY);
    authListeners.forEach((l) => l());
  },

  async adminListSites() {
    requireAdmin();
    await wait();
    return load().sites.sort(bySort).map(withSitePlans);
  },

  async adminGetSite(id) {
    requireAdmin();
    await wait();
    const site = load().sites.find((s) => s.id === id);
    return site ? withSitePlans(site) : null;
  },

  async adminSaveSite(site, removedTypeIds) {
    requireAdmin();
    await wait(400);
    const store = load();
    const deactivatedTypes: string[] = [];
    let types = site.types;
    for (const typeId of removedTypeIds) {
      const prev = store.sites.find((s) => s.id === site.id)?.types.find((t) => t.id === typeId);
      if (prev && store.requests.some((r) => r.typeId === typeId)) {
        types = [...types, { ...prev, active: false }];
        deactivatedTypes.push(typeId);
      }
    }
    const next = { ...site, types };
    const i = store.sites.findIndex((s) => s.id === site.id);
    if (i >= 0) store.sites[i] = next;
    else store.sites.push({ ...next, createdAt: new Date().toISOString() });
    save(store);
    return { deactivatedTypes };
  },

  async adminSetPublished(id, published) {
    requireAdmin();
    const store = load();
    store.sites = store.sites.map((s) => (s.id === id ? { ...s, published } : s));
    save(store);
  },

  async adminDeleteSite(id) {
    requireAdmin();
    const store = load();
    if (store.requests.some((r) => r.siteId === id)) return 'hasHistory';
    store.sites = store.sites.filter((s) => s.id !== id);
    save(store);
    return 'deleted';
  },

  async adminReorder(ids) {
    requireAdmin();
    const store = load();
    store.sites = store.sites.map((s) => ({ ...s, sortOrder: ids.indexOf(s.id) + 1 || ids.length + 1 }));
    save(store);
  },

  async adminListRequests() {
    requireAdmin();
    await wait();
    return load().requests.filter((r) => !r.deletedAt).map((r) => ({ ...r, canSoftDelete: true })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async adminGetRequest(id) {
    requireAdmin();
    await wait();
    const r = load().requests.find((x) => x.id === id && !x.deletedAt);
    return r ? { ...r, canSoftDelete: true } : null;
  },

  async adminCreateRequest(req) {
    requireAdmin();
    await wait(400);
    const store = load();
    const site = store.sites.find((s) => s.id === req.siteId);
    if (!site) throw new BackendError('현장을 찾을 수 없어요.');
    if (req.typeId && !site.types.some((t) => t.id === req.typeId)) throw new BackendError('선택한 타입이 이 현장에 없어요.');
    if (req.status === 'confirmed' && req.kind !== 'visit') throw new BackendError('예약 확정은 방문예약에만 쓸 수 있어요.');
    if (req.kind === 'visit' && !req.preferredAt) throw new BackendError('방문 일시를 입력해 주세요.');
    const id = newUuid();
    // Manual entries never enqueue an SMS (mirrors the trigger in 20261201_njs_manual_requests.sql).
    store.requests.unshift({ ...req, id, createdAt: new Date().toISOString(), deletedAt: null, canSoftDelete: true });
    save(store);
    return id;
  },

  async adminDeleteRequest(id) {
    requireAdmin();
    await wait(400);
    const store = load();
    const req = store.requests.find((r) => r.id === id && !r.deletedAt);
    if (!req) throw new BackendError('접수를 찾을 수 없어요.');
    if (req.customerName.includes('삭제실패')) throw new BackendError('접수를 삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.'); // demo-only failure path
    req.deletedAt = new Date().toISOString();
    // Mirrors the migration: pending alerts for a deleted request are cancelled.
    const n = store.notifications[id];
    if (n && (n.status === 'pending' || n.status === 'failed')) store.notifications[id] = { ...n, status: 'failed', lastError: '접수 삭제' };
    save(store);
  },

  async adminSavePushSubscription(sub) {
    requireAdmin();
    localStorage.setItem('naejipshorts:demo-push', JSON.stringify(sub));
  },

  async adminDeletePushSubscription() {
    requireAdmin();
    localStorage.removeItem('naejipshorts:demo-push');
  },

  async adminMarkRequestViewed(id) {
    requireAdmin();
    const store = load();
    const request = store.requests.find((r) => r.id === id && !r.deletedAt);
    if (!request) return null;
    if (request.viewedAt) return request.viewedAt;
    request.viewedAt = new Date().toISOString();
    save(store);
    return request.viewedAt;
  },

  async adminUpdateRequestStatus(id, status) {
    requireAdmin();
    const store = load();
    const req = store.requests.find((r) => r.id === id);
    if (!req) throw new BackendError('접수를 찾을 수 없어요.');
    if (status === 'confirmed' && req.kind !== 'visit') throw new BackendError('예약 확정은 방문예약에만 쓸 수 있어요.');
    req.status = status;
    save(store);
  },

  async adminGetNotification(requestId) {
    requireAdmin();
    return load().notifications[requestId] ?? null;
  },

  async uploadImage(_siteId, file) {
    requireAdmin();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new BackendError('이미지를 읽을 수 없어요.'));
      r.readAsDataURL(file);
    });
  },
};

export function resetDemoData() {
  localStorage.removeItem(KEY);
}
