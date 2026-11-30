import type { Site } from '../types';
import { Icon } from './Icon';

export function StatusBadge({ status }: { status: Site['status'] }) {
  const cls = status === '분양중' ? 'badge-green' : status === '분양예정' ? 'badge-amber' : 'badge-gray';
  return <span className={`badge ${cls}`}>{status}</span>;
}

export function SiteImage({ src, alt = '' }: { src: string; alt?: string }) {
  return src ? <img src={src} alt={alt} loading="lazy" /> : <div className="img-placeholder" aria-hidden="true" />;
}

/** First line of the public price, or '' when there is none or it is not public. */
export function priceSummary(site: Site) {
  if (!site.pricePublic) return '';
  const first = site.price.split('\n').map((l) => l.trim()).find(Boolean);
  if (first) return first;
  return site.types.map((t) => t.price.trim()).find(Boolean) ?? '';
}

/** Horizontal list card used on home (추천 and 지역별). Always opens the in-app detail page. */
export function SiteCard({ site }: { site: Site }) {
  const price = priceSummary(site);
  const place = site.address ? shortAddress(site.address) : site.region;
  return (
    <a className="site-card" href={`/sites/${site.id}`}>
      <div className="site-card-img">
        <SiteImage src={site.heroImage} />
        <StatusBadge status={site.status} />
      </div>
      <div className="site-card-body">
        <strong>{site.name}</strong>
        <span className="site-card-place">{place}</span>
        <span className="site-card-meta">
          {site.saleType}
          {price && (
            <>
              <i aria-hidden="true"> · </i>
              {price}
            </>
          )}
        </span>
      </div>
      <Icon name="chevronRight" size={18} className="site-card-arrow" />
    </a>
  );
}

/** "경기도 김포시 고촌읍 예시로 123" → "경기도 김포시 고촌읍" (first three tokens). */
export function shortAddress(address: string) {
  return address.split(/\s+/).slice(0, 3).join(' ');
}
