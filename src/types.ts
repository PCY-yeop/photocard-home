// Domain types. Field names map 1:1 to columns in supabase/schema.sql (camelCase ↔ snake_case).

export type SaleStatus = '분양중' | '분양예정' | '분양완료';
export type SaleType = '아파트' | '오피스텔' | '민간임대' | '도시형생활주택';

export const SALE_STATUSES: SaleStatus[] = ['분양중', '분양예정', '분양완료'];
export const SALE_TYPES: SaleType[] = ['아파트', '오피스텔', '민간임대', '도시형생활주택'];
export const REGIONS = ['서울', '경기', '인천', '부산', '대구', '대전', '광주', '울산', '세종', '강원', '충청', '전라', '경상', '제주'] as const;
export type Region = (typeof REGIONS)[number];

/** One row of the 사업개요 table, e.g. { label: '세대수', value: '1,240세대' }. */
export interface OverviewItem {
  label: string;
  value: string;
}

export interface FloorPlan {
  id: string;
  type: string; // e.g. "84A"
  area: string; // e.g. "전용 84.97㎡"
  image: string; // URL or data URL (prototype); Supabase Storage URL later
  description: string;
}

export interface ShortVideo {
  id: string;
  title: string;
  url: string; // YouTube Shorts / Instagram Reels URL
  thumbnail?: string;
}

export interface Site {
  id: string;
  name: string;
  status: SaleStatus;
  saleType: SaleType;
  region: Region;
  address: string;
  heroImage: string;
  summary: string; // one-line catch phrase for cards
  overview: OverviewItem[];
  location: string; // 입지환경 (newline-separated bullet text)
  floorPlans: FloorPlan[];
  price: string; // 분양가 (free text)
  benefits: string; // 혜택 (free text)
  shorts: ShortVideo[];
  contactPhone: string; // 상담 연락처 (shown in bottom CTA)
  visitPhone: string; // 방문예약 수신번호 (admin-only; for SMS notification later)
  published: boolean;
  featured: boolean; // 추천 분양 현장
  sortOrder: number; // 메인 노출 순서 (ascending)
  createdAt: string;
  updatedAt: string;
}

export interface SiteSettings {
  brandName: string;
  youtubeUrl: string;
  instagramUrl: string;
  kakaoChannelUrl: string;
  defaultPhone: string;
}
