// Data access boundary. UI code only talks to `SiteRepository`.
// Prototype: localStorageRepository. Production: implement the same interface with Supabase
// (see supabase/schema.sql and HANDOFF.md) and swap it in `repo` below.
import type { Site, SiteSettings } from '../types';
import { seedSettings, seedSites } from './seed';

export interface SiteRepository {
  listSites(): Promise<Site[]>; // all sites, sorted by sortOrder (admin)
  listPublishedSites(): Promise<Site[]>; // public site
  getSite(id: string): Promise<Site | undefined>;
  saveSite(site: Site): Promise<Site>; // insert or update
  deleteSite(id: string): Promise<void>;
  reorderSites(idsInOrder: string[]): Promise<void>;
  getSettings(): Promise<SiteSettings>;
  resetToSample(): Promise<void>;
}

const SITES_KEY = 'naejipshorts:sites:v1';
const SETTINGS_KEY = 'naejipshorts:settings:v1';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // Quota exceeded is the likely cause (large uploaded images as data URLs).
    throw new Error('브라우저 저장 공간이 부족합니다. 이미지 크기를 줄여 주세요.', { cause: e });
  }
}

const bySort = (a: Site, b: Site) => a.sortOrder - b.sortOrder;

export const localStorageRepository: SiteRepository = {
  async listSites() {
    return read<Site[]>(SITES_KEY, seedSites).slice().sort(bySort);
  },
  async listPublishedSites() {
    return (await this.listSites()).filter((s) => s.published);
  },
  async getSite(id) {
    return (await this.listSites()).find((s) => s.id === id);
  },
  async saveSite(site) {
    const sites = await this.listSites();
    const stamped = { ...site, updatedAt: new Date().toISOString() };
    const idx = sites.findIndex((s) => s.id === site.id);
    if (idx >= 0) sites[idx] = stamped;
    else sites.push({ ...stamped, sortOrder: sites.length ? Math.max(...sites.map((s) => s.sortOrder)) + 1 : 1 });
    write(SITES_KEY, sites);
    return stamped;
  },
  async deleteSite(id) {
    write(SITES_KEY, (await this.listSites()).filter((s) => s.id !== id));
  },
  async reorderSites(ids) {
    const sites = await this.listSites();
    const next = sites.map((s) => ({ ...s, sortOrder: ids.indexOf(s.id) + 1 || sites.length + 1 }));
    write(SITES_KEY, next);
  },
  async getSettings() {
    return read<SiteSettings>(SETTINGS_KEY, seedSettings);
  },
  async resetToSample() {
    localStorage.removeItem(SITES_KEY);
    localStorage.removeItem(SETTINGS_KEY);
  },
};

export const repo: SiteRepository = localStorageRepository;

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function emptySite(): Site {
  const now = new Date().toISOString();
  return {
    id: newId('site'),
    name: '',
    status: '분양중',
    saleType: '아파트',
    region: '경기',
    address: '',
    heroImage: '',
    summary: '',
    overview: [
      { label: '사업규모', value: '' },
      { label: '세대수', value: '' },
      { label: '전용면적', value: '' },
    ],
    location: '',
    floorPlans: [],
    price: '',
    benefits: '',
    shorts: [],
    contactPhone: '',
    visitPhone: '',
    published: false,
    featured: false,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
  };
}
