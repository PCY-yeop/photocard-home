import { useMemo, useState } from 'react';
import { ConsultBar } from '../components/ConsultBar';
import { PublicHeader } from '../components/Header';
import { Icon } from '../components/Icon';
import { FeaturedCard, SiteRow } from '../components/SiteCards';
import { emptyFilter, FilterSelects, filterSites, isFiltering, SearchBox, type FilterState } from '../components/SiteFilter';
import { ShortsModal, ShortThumb } from '../components/Shorts';
import { usePublishedSites } from '../data/useData';
import { listHref } from '../router';
import type { ShortVideo } from '../types';

export function Home() {
  const { data: sites = [], loading } = usePublishedSites();
  const [filter, setFilter] = useState<FilterState>(emptyFilter);
  const [playing, setPlaying] = useState<ShortVideo | null>(null);

  const featured = sites.filter((s) => s.featured);
  const latest = useMemo(() => sites.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.sortOrder - b.sortOrder), [sites]);
  const shorts = useMemo(() => sites.flatMap((s) => s.shorts.map((sh) => ({ ...sh, thumbnail: sh.thumbnail || s.heroImage, siteId: s.id }))), [sites]);
  const results = filterSites(sites, filter);
  const filtering = isFiltering(filter);

  return (
    <div className="page has-consult-bar">
      <PublicHeader />
      <section className="hero">
        <img src="/images/site-gimpo.jpg" alt="" className="hero-bg" />
        <div className="hero-inner">
          <h1>분양 현장을 한눈에</h1>
          <p>
            검증된 분양 정보를
            <br />
            내집쇼츠에서 만나보세요.
          </p>
          <SearchBox value={filter.query} onChange={(query) => setFilter({ ...filter, query })} />
        </div>
      </section>
      <div className="hero-filters">
        <FilterSelects sites={sites} value={filter} onChange={setFilter} />
      </div>

      {loading ? (
        <p className="empty">불러오는 중…</p>
      ) : filtering ? (
        <section className="section">
          <div className="section-head">
            <h2>검색 결과 {results.length}건</h2>
            <button className="link-btn" onClick={() => setFilter(emptyFilter)}>
              초기화
            </button>
          </div>
          {results.length ? (
            <div className="row-list">
              {results.map((s) => (
                <SiteRow key={s.id} site={s} />
              ))}
            </div>
          ) : (
            <p className="empty">조건에 맞는 현장이 없습니다.</p>
          )}
        </section>
      ) : (
        <>
          {featured.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>추천 분양 현장</h2>
                <a href={listHref({})}>
                  전체보기 <Icon name="chevronRight" size={14} />
                </a>
              </div>
              <div className="h-scroll featured-scroll">
                {featured.map((s) => (
                  <FeaturedCard key={s.id} site={s} />
                ))}
              </div>
            </section>
          )}

          {shorts.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>분양 쇼츠</h2>
                <a href={listHref({})}>
                  전체보기 <Icon name="chevronRight" size={14} />
                </a>
              </div>
              <div className="h-scroll shorts-scroll">
                {shorts.map((sh) => (
                  <ShortThumb key={sh.id} short={sh} onOpen={() => setPlaying(sh)} />
                ))}
              </div>
            </section>
          )}

          <section className="section">
            <div className="section-head">
              <h2>최신 분양 현장</h2>
              <a href={listHref({})}>
                전체보기 <Icon name="chevronRight" size={14} />
              </a>
            </div>
            <div className="row-list">
              {latest.slice(0, 5).map((s) => (
                <SiteRow key={s.id} site={s} />
              ))}
            </div>
          </section>
        </>
      )}

      <footer className="site-footer">
        <strong>내집쇼츠</strong>
        <p>본 사이트의 분양 정보는 참고용이며, 정확한 내용은 분양 상담을 통해 확인하세요.</p>
        <a href="#/studio">관리자 Studio</a>
      </footer>
      <ConsultBar />
      {playing && <ShortsModal short={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
