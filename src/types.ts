// Domain types. Field names map to columns in supabase/naejipshorts-bootstrap.sql and
// supabase/migrations/* (camelCase in TS ↔ snake_case in SQL). Tables: njs_sites, njs_site_types, njs_requests.

export type SaleStatus = '분양중' | '분양예정' | '분양완료';
export type SaleType = '아파트' | '오피스텔' | '민간임대' | '도시형생활주택';

export const SALE_STATUSES: SaleStatus[] = ['분양중', '분양예정', '분양완료'];
export const SALE_TYPES: SaleType[] = ['아파트', '오피스텔', '민간임대', '도시형생활주택'];
export const REGIONS = ['서울', '인천', '경기', '부산', '대구', '대전', '광주', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];

/** Home region tabs. '그외' = every region except 인천·서울·경기. */
export const HOME_REGION_TABS = ['전국', '인천', '서울', '경기', '그외'] as const;
export type HomeRegionTab = (typeof HOME_REGION_TABS)[number];

/** One row of the 사업개요 table, e.g. { label: '세대수', value: '1,240세대' }. */
export interface OverviewItem {
  label: string;
  value: string;
}

export interface ShortVideo {
  id: string;
  title: string;
  url: string; // YouTube Shorts URL
  thumbnail?: string;
}

/** One 단지배치도 image linked directly to a site. `title` is optional (e.g. '전체 배치도', '동별 배치도'). */
export interface SitePlanImage {
  id: string;
  image: string;
  title: string;
}

/**
 * Normalizes a site's 단지배치도 list: uses `sitePlans` when present, otherwise reads the legacy single
 * `sitePlanImage` as the first image, so sites registered before multi-image support need no re-upload.
 */
export function sitePlansOf(site: { sitePlans?: unknown; sitePlanImage?: string }): SitePlanImage[] {
  const list = Array.isArray(site.sitePlans) ? site.sitePlans : [];
  const plans = list
    .filter((p): p is Partial<SitePlanImage> => Boolean(p) && typeof p === 'object')
    .map((p, i) => ({ id: String(p.id || `plan-${i}`), image: String(p.image ?? '').trim(), title: String(p.title ?? '').trim() }))
    .filter((p) => p.image);
  if (plans.length) return plans;
  const legacy = (site.sitePlanImage ?? '').trim();
  return legacy ? [{ id: 'legacy-site-plan', image: legacy, title: '' }] : [];
}

/** 평형 타입 (njs_site_types). Registered once per site; reused by 평면도, 타입별 분양가 and the request form. */
export interface SiteType {
  id: string;
  siteId: string;
  label: string; // e.g. "84A"
  active: boolean;
  sortOrder: number;
  area: string; // e.g. "전용 84.97㎡"
  planImage: string;
  description: string;
  price: string; // 타입별 분양가 (free text, optional)
}

export interface Site {
  id: string;
  name: string;
  region: string;
  address: string;
  saleType: string;
  status: SaleStatus;
  heroImage: string;
  blogUrl: string; // 현장별 블로그 글 주소 (not the blog home)
  summary: string;
  overview: OverviewItem[];
  location: string; // 입지환경, newline-separated
  locationImages: string[];
  /** Legacy single 단지배치도 image (njs_sites.site_plan_image). Kept in sync with the first of `sitePlans`. */
  sitePlanImage: string;
  /** 단지배치도 images in registration order (njs_sites.site_plans, migration 20261206). */
  sitePlans: SitePlanImage[];
  price: string; // 공통 분양가 안내 (free text)
  pricePublic: boolean;
  benefits: string; // newline-separated
  shorts: ShortVideo[];
  published: boolean;
  sortOrder: number;
  createdAt: string;
  types: SiteType[]; // public reads: active types only; admin reads: all
}

export type RequestKind = 'visit' | 'consultation' | 'price';
export type RequestStatus = 'new' | 'contacted' | 'confirmed' | 'closed';

export const REQUEST_KIND_LABEL: Record<RequestKind, string> = {
  visit: '방문예약',
  consultation: '방문 문의',
  price: '분양가 문의', // legacy kind kept for existing rows
};
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  new: '신규',
  contacted: '연락 완료',
  confirmed: '예약 확정',
  closed: '종료',
};

export interface NewRequest {
  siteId: string;
  typeId: string | null; // null = 미정
  kind: 'visit' | 'consultation';
  customerName: string;
  customerPhone: string;
  preferredAt: string | null; // ISO timestamp, visit only
  note: string;
  contactConsent: true;
}

/** 'web' = 고객 폼, 'phone' / 'sms' = 관리자가 직접 추가 (migration 20261201_njs_manual_requests.sql). */
export type RequestSource = 'web' | 'phone' | 'sms';
export const REQUEST_SOURCE_LABEL: Record<RequestSource, string> = { web: '웹 접수', phone: '전화', sms: '문자' };

/** A request the operator types in after a phone call or text message. */
export interface AdminNewRequest {
  siteId: string;
  typeId: string | null;
  kind: 'visit' | 'consultation';
  source: 'phone' | 'sms';
  status: RequestStatus;
  customerName: string;
  customerPhone: string;
  preferredAt: string | null;
  note: string;
  contactConsent: true;
}

export interface CustomerRequest {
  id: string;
  siteId: string;
  typeId: string | null;
  kind: RequestKind;
  source: RequestSource;
  /** Soft delete (migration 20261202_njs_soft_delete_push.sql). Deleted rows are hidden from the inbox. */
  deletedAt: string | null;
  viewedAt?: string | null;
  /** false until the soft-delete migration is applied: the 접수 삭제 button stays disabled. */
  canSoftDelete: boolean;
  customerName: string;
  customerPhone: string;
  preferredAt: string | null;
  note: string;
  status: RequestStatus;
  createdAt: string;
}

export type NotificationStatus = 'pending' | 'sending' | 'sent' | 'failed';
export interface RequestNotification {
  status: NotificationStatus;
  attempts: number;
  lastError: string;
  sentAt: string | null;
}

export function isNewRequest(request: CustomerRequest): boolean {
  return request.status === 'new' && !request.viewedAt;
}
