import { useState, type ReactNode } from 'react';
import { TopBar } from '../components/Header';
import { BlogMark, Icon, type IconName } from '../components/Icon';
import { ZoomableImage } from '../components/Lightbox';
import { ShortsModal, ShortThumb } from '../components/Shorts';
import { SiteImage, StatusBadge } from '../components/SiteCards';
import { backend } from '../data';
import { useAsync } from '../data/useData';
import { externalHttpUrl } from '../lib/url';
import { goBack, navigate } from '../router';
import type { ShortVideo, Site } from '../types';

type SectionKey = 'overview' | 'location' | 'siteplan' | 'plans' | 'price';

export function lines(text: string) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean);
}

/** Which sections have anything to show. Empty sections are left out entirely. */
function sectionsFor(site: Site): { key: SectionKey; title: string; icon: IconName }[] {
  const overview = site.overview.filter((o) => o.label.trim() && o.value.trim());
  const hasPrice = site.pricePublic && (site.price.trim() || site.types.some((t) => t.price.trim()));
  const all: { key: SectionKey; title: string; icon: IconName; show: boolean }[] = [
    { key: 'overview', title: '사업개요', icon: 'building', show: overview.length > 0 },
    { key: 'location', title: '입지환경', icon: 'pin', show: lines(site.location).length > 0 || site.locationImages.length > 0 },
    { key: 'siteplan', title: '단지배치도', icon: 'map', show: site.sitePlans.length > 0 },
    { key: 'plans', title: '평면도', icon: 'plan', show: site.types.some((t) => t.planImage || t.area || t.description) },
    { key: 'price', title: '분양가·혜택', icon: 'coins', show: Boolean(hasPrice) || lines(site.benefits).length > 0 },
  ];
  return all.filter((s) => s.show);
}

function Accordion({ title, icon, open, onToggle, children }: { title: string; icon: IconName; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className={`acc-item ${open ? 'open' : ''}`}>
      <button className="acc-head" aria-expanded={open} onClick={onToggle}>
        <span className="acc-icon">
          <Icon name={icon} size={22} />
        </span>
        <strong>{title}</strong>
        <Icon name="chevronDown" size={20} className="acc-caret" />
      </button>
      {open && <div className="acc-body">{children}</div>}
    </div>
  );
}

function PlansBody({ site, typeId, onSelect }: { site: Site; typeId: string; onSelect: (id: string) => void }) {
  const types = site.types.filter((t) => t.planImage || t.area || t.description);
  const current = types.find((t) => t.id === typeId) ?? types[0];
  return (
    <div>
      <div className="chip-row" role="tablist" aria-label="평형 타입">
        {types.map((t) => (
          <button key={t.id} role="tab" aria-selected={t === current} className={`chip ${t === current ? 'chip-on' : ''}`} onClick={() => onSelect(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <figure className="plan-figure">
        {current.planImage ? <ZoomableImage src={current.planImage} alt={`${current.label} 평면도`} className="plan-img" /> : null}
        {(current.area || current.description) && (
          <figcaption>
            {current.area && <strong>{current.area}</strong>}
            {current.description && <span>{current.description}</span>}
          </figcaption>
        )}
      </figure>
    </div>
  );
}

function PriceBody({ site }: { site: Site }) {
  const typePrices = site.pricePublic ? site.types.filter((t) => t.price.trim()) : [];
  const benefits = lines(site.benefits);
  return (
    <div className="price-box">
      {site.pricePublic && lines(site.price).map((l, i) => <p key={i} className="price">{l}</p>)}
      {typePrices.length > 0 && (
        <dl className="kv type-prices">
          {typePrices.map((t) => (
            <div key={t.id}>
              <dt>{t.label}</dt>
              <dd>{t.price}</dd>
            </div>
          ))}
        </dl>
      )}
      {benefits.length > 0 && (
        <>
          <h3 className="sub-title">혜택</h3>
          <ul className="bullets">
            {benefits.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function SiteDetail({ id, initialTypeId }: { id: string; initialTypeId: string }) {
  const { data: site, loading, error, reload } = useAsync(() => backend.getPublicSite(id), [id]);
  const [open, setOpen] = useState<Set<SectionKey> | null>(null); // null = default (first section open)
  const [typeId, setTypeId] = useState(initialTypeId);
  const [playing, setPlaying] = useState<ShortVideo | null>(null);
  const back = () => goBack('/');

  if (loading) {
    return (
      <div className="page">
        <TopBar back={back} />
        <p className="empty">불러오는 중…</p>
      </div>
    );
  }
  if (error || !site) {
    return (
      <div className="page">
        <TopBar back={back} />
        <div className="empty-state">
          <h1>{error ? '현장 정보를 불러오지 못했어요' : '현장을 찾을 수 없어요'}</h1>
          <p>{error ?? '비공개로 바뀌었거나 삭제된 현장이에요.'}</p>
          {error ? (
            <button className="btn btn-navy" onClick={reload}>
              다시 시도
            </button>
          ) : (
            <a className="btn btn-navy" href="/">
              홈으로
            </a>
          )}
        </div>
      </div>
    );
  }

  const sections = sectionsFor(site);
  // 사업개요 opens first (or the first section that exists when 사업개요 is empty).
  const defaultOpen = () => new Set<SectionKey>(sections[0] ? [sections[0].key] : []);
  const isOpen = (k: SectionKey) => (open ?? defaultOpen()).has(k);
  const toggle = (k: SectionKey) =>
    setOpen((prev) => {
      const next = new Set(prev ?? defaultOpen());
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const blogUrl = externalHttpUrl(site.blogUrl);
  const overview = site.overview.filter((o) => o.label.trim() && o.value.trim());
  const typeQuery = site.types.some((t) => t.id === typeId) ? `&type=${typeId}` : '';
  const selectType = (tid: string) => {
    setTypeId(tid);
    navigate(`/sites/${site.id}?type=${tid}`, { replace: true });
  };

  return (
    <div className="page has-bottom-bar">
      <TopBar back={back} />
      <div className="detail-hero">
        <SiteImage src={site.heroImage} alt={site.name} />
      </div>
      <div className="detail-head">
        <StatusBadge status={site.status} />
        <h1>{site.name}</h1>
        <p className="addr">
          <Icon name="pin" size={16} />
          {site.address || site.region}
        </p>
        {site.summary && <p className="summary">{site.summary}</p>}
      </div>

      <div className="section accordion">
        {sections.map((s) => (
          <Accordion key={s.key} title={s.title} icon={s.icon} open={isOpen(s.key)} onToggle={() => toggle(s.key)}>
            {s.key === 'overview' && (
              <dl className="kv">
                {overview.map((o, i) => (
                  <div key={i}>
                    <dt>{o.label}</dt>
                    <dd>{o.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {s.key === 'location' && (
              <>
                {lines(site.location).length > 0 && (
                  <ul className="bullets">
                    {lines(site.location).map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                )}
                {site.locationImages.map((src, i) => (
                  <ZoomableImage key={src + i} src={src} alt={`입지환경 이미지 ${i + 1}`} className="body-img" />
                ))}
              </>
            )}
            {s.key === 'siteplan' && (
              <div className="site-plan-list">
                {site.sitePlans.map((plan, i) => (
                  <figure className="site-plan-item" key={plan.id}>
                    {plan.title && <figcaption className="site-plan-title">{plan.title}</figcaption>}
                    <ZoomableImage src={plan.image} alt={`${site.name} ${plan.title || `단지배치도 ${i + 1}`}`} className="body-img" />
                  </figure>
                ))}
              </div>
            )}
            {s.key === 'plans' && <PlansBody site={site} typeId={typeId} onSelect={selectType} />}
            {s.key === 'price' && <PriceBody site={site} />}
          </Accordion>
        ))}
      </div>

      {site.shorts.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>현장 영상</h2>
          </div>
          {site.shorts.length === 1 ? (
            <div className="shorts-single">
              <ShortThumb short={site.shorts[0]} fallback={site.heroImage} onOpen={() => setPlaying(site.shorts[0])} />
            </div>
          ) : (
            <div className="h-scroll shorts-scroll">
              {site.shorts.map((sh) => (
                <ShortThumb key={sh.id} short={sh} fallback={site.heroImage} onOpen={() => setPlaying(sh)} />
              ))}
            </div>
          )}
        </section>
      )}

      {blogUrl && (
        <div className="section">
          <a className="blog-btn" href={blogUrl} target="_blank" rel="noreferrer">
            <BlogMark size={22} />
            블로그에서 현장 안내 보기
            <Icon name="external" size={16} />
          </a>
        </div>
      )}

      <div className="bottom-bar">
        <a className="btn btn-outline" href={`/sites/${site.id}/request?kind=consultation${typeQuery}`}>
          방문 문의
        </a>
        <a className="btn btn-yellow" href={`/sites/${site.id}/request?kind=visit${typeQuery}`}>
          <Icon name="calendar" size={18} />
          방문예약 요청
        </a>
      </div>
      {playing && <ShortsModal short={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
