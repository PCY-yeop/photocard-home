import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog, toast } from '../../components/Feedback';
import { Icon } from '../../components/Icon';
import { SiteImage } from '../../components/SiteCards';
import { backend } from '../../data';
import { useAsync } from '../../data/useData';
import { navigate } from '../../router';
import type { Site } from '../../types';
import { AdminHeader } from './AdminLayout';

export function AdminSites({ embedded = false, selectedId, reloadToken = 0 }: { embedded?: boolean; selectedId?: string; reloadToken?: number } = {}) {
  const { data, error, loading, reload } = useAsync(() => backend.adminListSites(), [reloadToken]);
  const [sites, setSites] = useState<Site[]>([]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'unpublish'; site: Site } | null>(null);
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

  async function run(task: () => Promise<unknown>, msg: string) {
    try {
      await task();
      toast(msg);
    } catch (e) {
      toast(e instanceof Error ? e.message : '저장하지 못했어요.');
    }
    reload();
  }

  function persistOrder(next: Site[]) {
    setSites(next);
    run(() => backend.adminReorder(next.map((s) => s.id)), '노출 순서를 바꿨어요');
  }

  function move(id: string, delta: number) {
    const i = sites.findIndex((s) => s.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= sites.length) return;
    const next = sites.slice();
    [next[i], next[j]] = [next[j], next[i]];
    persistOrder(next);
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
    if (data && data.some((s, i) => sites[i]?.id !== s.id)) persistOrder(sites);
  }

  async function remove(site: Site) {
    try {
      const result = await backend.adminDeleteSite(site.id);
      if (result === 'hasHistory') {
        setConfirm({ kind: 'unpublish', site });
        return;
      }
      toast('현장을 삭제했어요');
      if (embedded && selectedId === site.id) navigate('/admin');
    } catch (e) {
      toast(e instanceof Error ? e.message : '삭제하지 못했어요.');
    }
    setConfirm(null);
    reload();
  }

  return (
    <div className={embedded ? "admin-pane" : "page admin"}>
      {!embedded && <AdminHeader active="sites" />}
      <section className="studio-hero">
        <div>
          <h1>현장 관리</h1>
          <p>위에 있는 현장부터 홈에 먼저 보여요.</p>
        </div>
        <a className="btn btn-sm btn-navy" href="/admin/sites/new">
          <Icon name="plus" size={16} /> 현장 추가
        </a>
      </section>

      <section className="section">
        {loading && !data ? (
          <p className="empty">불러오는 중…</p>
        ) : error ? (
          <div className="empty">
            <p>{error}</p>
            <button className="link-btn" onClick={reload}>
              다시 시도
            </button>
          </div>
        ) : (
          <>
            <p className="hint">⠿ 손잡이를 끌거나 ⋮ 메뉴에서 순서를 바꾸세요. 총 {sites.length}곳</p>
            <div className="admin-list" ref={listRef}>
              {sites.map((s, i) => (
                <div key={s.id} data-site-id={s.id} className={`admin-card ${dragId === s.id ? "dragging" : ""} ${selectedId === s.id ? "selected" : ""}`}>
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
                      <span className="badge badge-line">{s.region}</span>
                    </div>
                  </div>
                  <a className="btn btn-sm" href={`/admin/sites/${s.id}`}>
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
                        <button role="menuitem" onClick={() => run(() => backend.adminSetPublished(s.id, !s.published), s.published ? '비공개로 바꿨어요' : '공개로 바꿨어요')}>
                          <Icon name={s.published ? 'eyeOff' : 'eye'} size={16} /> {s.published ? '비공개로 전환' : '공개로 전환'}
                        </button>
                        {s.published && (
                          <a role="menuitem" href={`/sites/${s.id}`} target="_blank" rel="noreferrer">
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
                  <p>등록된 현장이 없어요.</p>
                  <a className="btn btn-navy" href="/admin/sites/new">
                    첫 현장 추가하기
                  </a>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {confirm?.kind === 'delete' && (
        <ConfirmDialog
          title="현장 삭제"
          message={`'${confirm.site.name}' 현장을 삭제할까요? 되돌릴 수 없어요. 접수 이력이 있는 현장은 삭제하지 않고 비공개로 바꿀 수 있어요.`}
          confirmLabel="삭제"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => remove(confirm.site)}
        />
      )}
      {confirm?.kind === 'unpublish' && (
        <ConfirmDialog
          title="접수 이력이 있는 현장"
          message={`'${confirm.site.name}'에는 고객 접수 이력이 있어 삭제할 수 없어요. 이력을 보존하고 비공개로 바꿀까요?`}
          confirmLabel="비공개로 전환"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const site = confirm.site;
            setConfirm(null);
            run(() => backend.adminSetPublished(site.id, false), '비공개로 바꿨어요');
          }}
        />
      )}
    </div>
  );
}
