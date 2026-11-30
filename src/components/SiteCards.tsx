import type { Site } from '../types';
import { Icon } from './Icon';

export function StatusBadge({ status }: { status: Site['status'] }) {
  const cls = status === '분양중' ? 'badge-green' : status === '분양예정' ? 'badge-amber' : 'badge-gray';
  return <span className={`badge ${cls}`}>{status}</span>;
}

export function SiteImage({ src, alt = '' }: { src: string; alt?: string }) {
  return src ? <img src={src} alt={alt} loading="lazy" /> : <div className="img-placeholder" aria-hidden="true" />;
}

/** Large card used in the 추천 분양 현장 carousel. */
export function FeaturedCard({ site }: { site: Site }) {
  return (
    <a className="featured-card" href={`#/sites/${site.id}`}>
      <div className="featured-img">
        <SiteImage src={site.heroImage} />
        <StatusBadge status={site.status} />
      </div>
      <div className="featured-body">
        <div>
          <strong>{site.name}</strong>
          <span>{site.summary || site.address}</span>
        </div>
        <Icon name="chevronRight" size={20} />
      </div>
    </a>
  );
}

/** Compact row card used in 최신 분양 현장 and search results. */
export function SiteRow({ site }: { site: Site }) {
  return (
    <a className="site-row" href={`#/sites/${site.id}`}>
      <div className="site-row-img">
        <SiteImage src={site.heroImage} />
        <StatusBadge status={site.status} />
      </div>
      <div className="site-row-body">
        <strong>{site.name}</strong>
        <span>{site.address}</span>
        <small>
          {site.saleType} · {site.price.split('\n')[0]}
        </small>
      </div>
      <Icon name="chevronRight" size={20} />
    </a>
  );
}
