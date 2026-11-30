import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog, toast } from '../../components/Feedback';
import { StudioHeader } from '../../components/Header';
import { Icon } from '../../components/Icon';
import { SiteImage } from '../../components/SiteCards';
import { repo } from '../../data/repository';
import { useAsync } from '../../data/useData';
import type { Site } from '../../types';

export function StudioList() {
  const { data, reload } = useAsync(() => repo.listSites(), []);
  const [sites, setSites] = useState<Site[]>([]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'delete'; site: Site } | { kind: 'reset' } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (data) setSites(data);
  }, [data]);

  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuFor]);

  async function persistOrder(next: Site[]) {
    setSites(next);
    await repo.reorderSites(next.map((s) => s.id));
    reload();
  }

  function move(id: string, delta: number) {
    const i = sites.findIndex((s) => s.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= sites.length) return;
    const next = sites.slice();
    [next[i], next[j]] = [next[j], next[i]];
    persistOrder(next);
    toast('노출 순서를 변경했습니다');
  }

  async function update(site: Site, patch: Partial<Site>, msg: string) {
    await repo.saveSite({ ...site, ...patch });
    toast(msg);
    reload();
  }

  // Touch/mouse drag reorder on the grip handle (pointer events work on phones too).
  function onGripDown(e: React.PointerEvent, id: string) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragId(id);
  }
  function onGripMove(e: React.PointerEvent) {
    if (!dragId || !listRef.current) return;
    const items = Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-site-id]'));
    const from = sites.findIndex((s) => s.id === dragId);
    let to = items.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    if (to === -1) to = items.length - 1;
    else if (to > from) to -= 1;
    if (to !== from && to >= 0) {
      const next = sites.slice();
      const [m] = next.splice(from, 1);
      next.splice(to, 0, m);
      setSites(next);
    }
  }
  function onGripUp() {
    if (!dragId) return;
    setDragId(null);
    const changed = data && data.some((s, i) => sites[i]?.id !== s.id);
    if (changed) {
      persistOrder(sites);
      toast('노출 순서를 변경했습니다');
    }
  }

  return (
    <div className="page studio">
      <StudioHeader />
      <section className="studio-hero">
        <div>
          <h1>현장 관리</h1>
          <p>등록한 분양 현장을 관리하세요.</p>
        </div>
        <a className="btn btn-primary" href="#/studio/new">
          <Icon name="plus" size={18} /> 현장 추가
        </a>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="with-info">
            노출 순서
            <span className="info-tip" tabIndex={0} aria-label="위에 있는 현장부터 홈에 먼저 노출됩니다. 손잡이를 끌거나 메뉴에서 순서를 바꾸세요.">
              <Icon name="info" size={16} />
            </span>
          </h2>
          <span className="muted small">총 {sites.length}개</span>
        </div>
        <p className="hint">위에 있는 현장부터 홈에 먼저 노출됩니다. ⠿ 손잡이를 끌어 순서를 바꾸세요.</p>

        <div className="admin-list" ref={listRef}>
          {sites.map((s, i) => (
            <div key={s.id} data-site-id={s.id} className={`admin-card ${dragId === s.id ? 'dragging' : ''}`}>
              <button
                className="grip"
                aria-label={`${s.name} 순서 이동`}
                onPointerDown={(e) => onGripDown(e, s.id)}
                onPointerMove={onGripMove}
                onPointerUp={onGripUp}
                onPointerCancel={onGripUp}
              >
                <Icon name="grip" size={18} />
              </button>
              <div className="admin-thumb">
                <SiteImage src={s.heroImage} />
              </div>
              <div className="admin-info">
                <strong>{s.name}</strong>
                <div className="admin-tags">
                  <span className={`badge ${s.published ? 'badge-green' : 'badge-gray'}`}>{s.published ? '공개' : '비공개'}</span>
                  {s.featured && <span className="badge badge-amber">추천</span>}
                </div>
              </div>
              <a className="btn btn-outline btn-sm" href={`#/studio/${s.id}/edit`}>
                <Icon name="edit" size={14} /> 수정
              </a>
              <div className="menu-wrap">
                <button
                  className="icon-btn"
                  aria-label={`${s.name} 더보기`}
                  aria-expanded={menuFor === s.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuFor(menuFor === s.id ? null : s.id);
                  }}
                >
                  <Icon name="more" size={20} />
                </button>
                {menuFor === s.id && (
                  <div className={`menu ${i >= 2 && i >= sites.length - 2 ? 'menu-up' : ''}`} role="menu">
                    <button role="menuitem" disabled={i === 0} onClick={() => move(s.id, -1)}>
                      <Icon name="arrowUp" size={16} /> 위로 이동
                    </button>
                    <button role="menuitem" disabled={i === sites.length - 1} onClick={() => move(s.id, 1)}>
                      <Icon name="arrowDown" size={16} /> 아래로 이동
                    </button>
                    <button role="menuitem" onClick={() => update(s, { published: !s.published }, s.published ? '비공개로 전환했습니다' : '공개로 전환했습니다')}>
                      <Icon name={s.published ? 'eyeOff' : 'eye'} size={16} /> {s.published ? '비공개로 전환' : '공개로 전환'}
                    </button>
                    <button role="menuitem" onClick={() => update(s, { featured: !s.featured }, s.featured ? '추천에서 뺐습니다' : '추천 현장으로 지정했습니다')}>
                      <Icon name="star" size={16} /> {s.featured ? '추천 해제' : '추천 현장 지정'}
                    </button>
                    {s.published && (
                      <a role="menuitem" href={`#/sites/${s.id}`}>
                        <Icon name="external" size={16} /> 공개 페이지 보기
                      </a>
                    )}
                    <button role="menuitem" className="danger" onClick={() => setConfirm({ kind: 'delete', site: s })}>
                      <Icon name="trash" size={16} /> 삭제
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {sites.length === 0 && (
            <div className="empty-state">
              <p>등록된 현장이 없습니다.</p>
              <a className="btn btn-primary" href="#/studio/new">첫 현장 추가하기</a>
            </div>
          )}
        </div>
      </section>

      <section className="section proto-note">
        <p>
          <strong>프로토타입 안내</strong> 관리자 인증 없이 열리며, 변경사항은 이 브라우저에만 저장됩니다.
        </p>
        <button className="link-btn" onClick={() => setConfirm({ kind: 'reset' })}>
          샘플 데이터로 초기화
        </button>
      </section>

      {confirm?.kind === 'delete' && (
        <ConfirmDialog
          title="현장 삭제"
          message={`'${confirm.site.name}' 현장을 삭제할까요? 삭제하면 공개 홈페이지에서도 사라집니다.`}
          confirmLabel="삭제"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            await repo.deleteSite(confirm.site.id);
            setConfirm(null);
            toast('현장을 삭제했습니다');
            reload();
          }}
        />
      )}
      {confirm?.kind === 'reset' && (
        <ConfirmDialog
          title="샘플 데이터로 초기화"
          message="이 브라우저에서 변경한 내용을 모두 지우고 샘플 데이터로 되돌릴까요?"
          confirmLabel="초기화"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            await repo.resetToSample();
            setConfirm(null);
            toast('샘플 데이터로 초기화했습니다');
            reload();
          }}
        />
      )}
    </div>
  );
}
