import type { Site } from '../types';
import { SALE_TYPES } from '../types';
import { Icon } from './Icon';

export interface FilterState {
  query: string;
  region: string;
  saleType: string;
}

export const emptyFilter: FilterState = { query: '', region: '', saleType: '' };

export function isFiltering(f: FilterState) {
  return Boolean(f.query.trim() || f.region || f.saleType);
}

export function filterSites(sites: Site[], f: FilterState) {
  const q = f.query.trim().toLowerCase();
  return sites.filter(
    (s) =>
      (!q || `${s.name} ${s.address} ${s.region}`.toLowerCase().includes(q)) &&
      (!f.region || s.region === f.region) &&
      (!f.saleType || s.saleType === f.saleType),
  );
}

export function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="search-box">
      <Icon name="search" size={20} />
      <input type="search" placeholder="지역 또는 현장명 검색" value={value} onChange={(e) => onChange(e.target.value)} aria-label="지역 또는 현장명 검색" />
      {value && (
        <button type="button" className="icon-btn" aria-label="검색어 지우기" onClick={() => onChange('')}>
          <Icon name="x" size={16} />
        </button>
      )}
    </label>
  );
}

export function FilterSelects({ sites, value, onChange }: { sites: Site[]; value: FilterState; onChange: (f: FilterState) => void }) {
  const regions = Array.from(new Set(sites.map((s) => s.region)));
  return (
    <div className="filter-row">
      <label className="select-pill">
        <Icon name="pin" size={18} />
        <select value={value.region} onChange={(e) => onChange({ ...value, region: e.target.value })} aria-label="지역">
          <option value="">전국</option>
          {regions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" size={16} className="caret" />
      </label>
      <label className="select-pill">
        <Icon name="layers" size={18} />
        <select value={value.saleType} onChange={(e) => onChange({ ...value, saleType: e.target.value })} aria-label="분양 유형">
          <option value="">분양 유형</option>
          {SALE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" size={16} className="caret" />
      </label>
    </div>
  );
}
