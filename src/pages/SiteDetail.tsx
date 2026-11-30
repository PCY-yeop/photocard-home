import { useState } from 'react';
import { ConsultBar } from '../components/ConsultBar';
import { PublicHeader } from '../components/Header';
import { Icon, type IconName } from '../components/Icon';
import { SiteImage, StatusBadge } from '../components/SiteCards';
import { ShortsModal, ShortThumb } from '../components/Shorts';
import { repo } from '../data/repository';
import { useAsync } from '../data/useData';
import type { ShortVideo, Site } from '../types';

type SectionKey = 'overview' | 'location' | 'plans' | 'price';

const SECTIONS: { key: SectionKey; title: string; sub: string; icon: IconName }[] = [
  { key: 'overview', title: '사업개요', sub: '사업규모, 세대수, 전용면적 등', icon: 'building' },
  { key: 'location', title: '입지환경', sub: '교통, 생활, 교육, 개발호재', icon: 'pin' },
  { key: 'plans', title: '평면도', sub: '타입별 평면, 구조, 특징', icon: 'plan' },
  { key: 'price', title: '분양가·혜택', sub: '분양가, 금융혜택, 특별혜택', icon: 'coins' },
];

function lines(text: string) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean);
}

function SectionBody({ site, k }: { site: Site; k: SectionKey }) {
  const [planIdx, setPlanIdx] = useState(0);
  if (k === 'overview')
    return (
      <dl className="kv">
        {site.overview.filter((o) => o.label || o.value).map((o, i) => (
          <div key={i}>
            <dt>{o.label}</dt>
            <dd>{o.value || '-'}</dd>
          </div>
        ))}
      </dl>
    );
  if (k === 'location')
    return (
      <ul className="bullets">
        {lines(site.location).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    );
  if (k === 'plans') {
    if (!site.floorPlans.length) return <p className="muted">등록된 평면도가 없습니다.</p>;
    const plan = site.floorPlans[Math.min(planIdx, site.floorPlans.length - 1)];
    return (
      <div>
        <div className="chip-row" role="tablist">
          {site.floorPlans.map((p, i) => (
            <button key={p.id} role="tab" aria-selected={p === plan} className={`chip ${p === plan ? 'chip-on' : ''}`} onClick={() => setPlanIdx(i)}>
              {p.type}
            </button>
          ))}
        </div>
        <figure className="plan-figure">
          <SiteImage src={plan.image} alt={`${plan.type} 평면도`} />
          <figcaption>
            <strong>{plan.area}</strong> {plan.description}
          </figcaption>
        </figure>
      </div>
    );
  }
  return (
    <div className="price-box">
      <p className="price">{site.price}</p>
      <ul className="bullets benefit">
        {lines(site.benefits).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

export function SiteDetail({ id }: { id: string }) {
  const { data: site, loading } = useAsync(() => repo.getSite(id), [id]);
  const [open, setOpen] = useState<SectionKey | null>(null);
  const [playing, setPlaying] = useState<ShortVideo | null>(null);

  if (loading) return <div className="page"><PublicHeader showSns={false} /><p className="empty">불러오는 중…</p></div>;
  if (!site || !site.published)
    return (
      <div className="page">
        <PublicHeader showSns={false} />
        <div className="empty-state">
          <h1>현장을 찾을 수 없습니다</h1>
          <p>삭제되었거나 비공개로 전환된 현장입니다.</p>
          <a className="btn btn-primary" href="#/">홈으로</a>
        </div>
      </div>
    );

  return (
    <div className="page has-consult-bar">
      <PublicHeader showSns={false} />
      <div className="detail-hero">
        <SiteImage src={site.heroImage} alt={site.name} />
      </div>
      <section className="detail-head">
        <StatusBadge status={site.status} />
        <h1>{site.name}</h1>
        <p className="addr">
          <Icon name="pin" size={16} /> {site.address}
        </p>
        <p className="muted">{site.saleType}{site.summary ? ` · ${site.summary}` : ''}</p>
      </section>

      <section className="section accordion">
        {SECTIONS.map((s) => {
          const isOpen = open === s.key;
          return (
            <div key={s.key} className={`acc-item ${isOpen ? 'open' : ''}`}>
              <button className="acc-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.key)}>
                <span className="acc-icon">
                  <Icon name={s.icon} size={26} />
                </span>
                <span className="acc-text">
                  <strong>{s.title}</strong>
                  <span>{s.sub}</span>
                </span>
                <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={20} />
              </button>
              {isOpen && (
                <div className="acc-body">
                  <SectionBody site={site} k={s.key} />
                </div>
              )}
            </div>
          );
        })}
      </section>

      {site.shorts.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>분양 쇼츠</h2>
          </div>
          <div className={site.shorts.length > 1 ? 'h-scroll shorts-lg-scroll' : ''}>
            {site.shorts.map((sh) => (
              <ShortThumb key={sh.id} short={sh} size="lg" fallback={site.heroImage} onOpen={() => setPlaying(sh)} />
            ))}
          </div>
        </section>
      )}

      <ConsultBar phone={site.contactPhone} />
      {playing && <ShortsModal short={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
