import { useState } from 'react';
import { ChannelStrip, HomeContactBar } from '../components/Channels';
import { TopBar } from '../components/Header';
import { SiteCard } from '../components/SiteCards';
import { config } from '../config';
import { backend } from '../data';
import { useAsync } from '../data/useData';
import { HOME_REGION_TABS, type HomeRegionTab, type Site } from '../types';

const MAIN_REGIONS = ['인천', '서울', '경기'];

export function regionTabOf(site: Site): HomeRegionTab {
  return MAIN_REGIONS.includes(site.region) ? (site.region as HomeRegionTab) : '그외';
}

export function Home() {
  const { data: sites = [], loading, error, reload } = useAsync(() => backend.listPublicSites(), []);
  const [tab, setTab] = useState<HomeRegionTab>('전국');
  const list = tab === '전국' ? sites : sites.filter((s) => regionTabOf(s) === tab);

  return (
    <div className="page has-bottom-bar">
      <TopBar />
      <section className="hero">
        <img src="/images/site-gimpo.jpg" alt="" className="hero-bg" />
        <div className="hero-inner">
          <img src="/images/naejipshorts-hero-logo-480.png" alt="내집쇼츠" className="hero-brand" width={480} height={170} />
          <h1>
            분양 현장을 <span>한눈에</span>
          </h1>
        </div>
      </section>
      <ChannelStrip />

      {/* Mobile: region tabs first, then the heading (column-reverse). PC: heading and tabs on one row. */}
      <section className="section home-list">
        <div className="list-head">
          <div className="section-head">
            <h2>{tab === '전국' ? '추천 분양 현장' : `${tab} 분양 현장`}</h2>
            {!loading && !error && <span className="muted small">{list.length}곳</span>}
          </div>
          <div className="region-tabs" role="tablist" aria-label="지역 선택">
            {HOME_REGION_TABS.map((name) => (
              <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'on' : ''} onClick={() => setTab(name)}>
                {name}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <p className="empty">불러오는 중…</p>
        ) : error ? (
          <div className="empty">
            <p>{error}</p>
            <button className="link-btn" onClick={reload}>
              다시 시도
            </button>
          </div>
        ) : list.length ? (
          <div className="card-list">
            {list.map((s) => (
              <SiteCard key={s.id} site={s} />
            ))}
          </div>
        ) : (
          <p className="empty">{tab === '전국' ? '공개된 현장이 아직 없어요.' : `${tab} 지역에 공개된 현장이 없어요.`}</p>
        )}
      </section>

      <footer className="site-footer">
        <strong>{config.brandName}</strong>
        <span>분양 상담 대표번호 {config.phone}</span>
      </footer>
      <HomeContactBar />
    </div>
  );
}
