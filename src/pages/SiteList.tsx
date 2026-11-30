import { useState } from 'react';
import { ConsultBar } from '../components/ConsultBar';
import { PublicHeader } from '../components/Header';
import { SiteRow } from '../components/SiteCards';
import { FilterSelects, filterSites, SearchBox, type FilterState } from '../components/SiteFilter';
import { usePublishedSites } from '../data/useData';

export function SiteList({ initial }: { initial: FilterState }) {
  const { data: sites = [], loading } = usePublishedSites();
  const [filter, setFilter] = useState<FilterState>(initial);
  const results = filterSites(sites, filter);
  return (
    <div className="page has-consult-bar">
      <PublicHeader />
      <section className="section list-filters">
        <h1 className="page-title">전체 분양 현장</h1>
        <SearchBox value={filter.query} onChange={(query) => setFilter({ ...filter, query })} />
        <FilterSelects sites={sites} value={filter} onChange={setFilter} />
      </section>
      <section className="section">
        <p className="muted">{loading ? '불러오는 중…' : `${results.length}개 현장`}</p>
        <div className="row-list">
          {results.map((s) => (
            <SiteRow key={s.id} site={s} />
          ))}
        </div>
        {!loading && results.length === 0 && <p className="empty">조건에 맞는 현장이 없습니다.</p>}
      </section>
      <ConsultBar />
    </div>
  );
}
