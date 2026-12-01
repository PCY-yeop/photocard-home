import { useRef, useState } from 'react';
import { ConfirmDialog, toast } from '../../components/Feedback';
import { Icon } from '../../components/Icon';
import { smsHref, telHref } from '../../config';
import { backend } from '../../data';
import { useAsync } from '../../data/useData';
import { formatKst, formatKstFull } from '../../lib/kst';
import { useAutoRefresh } from '../../lib/useAutoRefresh';
import { navigate } from '../../router';
import { REQUEST_KIND_LABEL, REQUEST_SOURCE_LABEL, REQUEST_STATUS_LABEL, isNewRequest, type CustomerRequest, type Site } from '../../types';
import { AdminHeader } from './AdminLayout';

function useSitesById() {
  const { data } = useAsync(() => backend.adminListSites(), []);
  const map = new Map<string, Site>();
  data?.forEach((s) => map.set(s.id, s));
  return map;
}

function typeLabel(sites: Map<string, Site>, req: CustomerRequest) {
  if (!req.typeId) return '미정';
  return sites.get(req.siteId)?.types.find((t) => t.id === req.typeId)?.label ?? '(삭제된 타입)';
}

function StatusBadge({ request }: { request: CustomerRequest }) {
  const { status } = request;
  if (status === 'new' && !isNewRequest(request)) return null;
  return <span className={`badge req-${status}`}>{REQUEST_STATUS_LABEL[status]}</span>;
}

/** Plain-text summary for the 복사하기 button. Missing visit time / note → '미입력'. */
export function requestCopyText(siteName: string, req: CustomerRequest) {
  return [
    `현장: ${siteName}`,
    `방문일시: ${req.preferredAt ? formatKstFull(req.preferredAt) : '미입력'}`,
    `이름: ${req.customerName}`,
    `연락처: ${req.customerPhone}`,
    `문의내용: ${req.note.trim() || '미입력'}`,
  ].join('\n');
}

export function AdminRequests() {
  const { data, error, loading, reload } = useAsync(() => backend.adminListRequests(), []);
  useAutoRefresh(reload); // new requests appear by themselves (every 20s and when the tab is reopened)
  const byId = useSitesById();
  const list = data ?? []; // newest first; soft-deleted requests are already excluded
  const newCount = list.filter(isNewRequest).length;

  return (
    <div className="page admin">
      <AdminHeader active="requests" />
      <section className="studio-hero">
        <div>
          <h1>예약·문의 접수함</h1>
          <p>
            새 요청 <strong className="new-count">{newCount}</strong>건 · 전체 {list.length}건
          </p>
        </div>
        <button className="btn btn-sm" onClick={reload}>
          새로고침
        </button>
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
        ) : list.length === 0 ? (
          <p className="empty">아직 접수된 요청이 없어요.</p>
        ) : (
          <div className="inbox-list">
            {list.map((r) => (
              <a key={r.id} href={`/admin/requests/${r.id}`} className={`inbox-row ${isNewRequest(r) ? 'is-new' : ''}`}>
                <div className="inbox-row-top">
                  <span className={`badge kind-${r.kind}`}>{REQUEST_KIND_LABEL[r.kind]}</span>
                  <StatusBadge request={r} />
                  {r.source !== 'web' && <span className="badge badge-line">{REQUEST_SOURCE_LABEL[r.source]}</span>}
                  <time className="muted small">{formatKst(r.createdAt)}</time>
                </div>
                <strong>
                  {r.customerName} · {typeLabel(byId, r)}
                </strong>
                <span className="muted small">{byId.get(r.siteId)?.name ?? '현장 정보 없음'}</span>
                {r.preferredAt && (
                  <span className="inbox-when">
                    <Icon name="calendar" size={14} /> 희망 {formatKst(r.preferredAt)}
                  </span>
                )}
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function AdminRequest({ id }: { id: string }) {
  const { data, error, loading } = useAsync(async () => {
    const request = await backend.adminGetRequest(id);
    if (!request || !isNewRequest(request) || (backend.mode === 'supabase' && request.viewedAt === undefined)) {
      return { request };
    }
    try {
      const viewedAt = await backend.adminMarkRequestViewed(id);
      return { request: { ...request, viewedAt }, readError: viewedAt ? undefined : '접수 확인 상태를 저장하지 못했어요.' };
    } catch (err) {
      return { request, readError: err instanceof Error ? err.message : '접수 확인 상태를 저장하지 못했어요.' };
    }
  }, [id]);
  const req = data?.request;
  const byId = useSitesById();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copyFallback, setCopyFallback] = useState('');
  const fallbackRef = useRef<HTMLTextAreaElement>(null);

  const siteName = req ? byId.get(req.siteId)?.name ?? '현장 정보 없음' : '';

  async function copy() {
    if (!req) return;
    const text = requestCopyText(siteName, req);
    setActionError('');
    try {
      await navigator.clipboard.writeText(text);
      setCopyFallback('');
      toast('접수 정보를 복사했어요');
    } catch {
      // Clipboard blocked (e.g. no permission): show the text selected so it can be copied by hand.
      setCopyFallback(text);
      requestAnimationFrame(() => {
        fallbackRef.current?.focus();
        fallbackRef.current?.select();
      });
    }
  }

  async function remove() {
    if (!req) return;
    setConfirmDelete(false);
    setBusy(true);
    setActionError('');
    try {
      await backend.adminDeleteRequest(req.id);
      toast('접수를 삭제했어요');
      navigate('/admin/requests', { replace: true });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : '접수를 삭제하지 못했어요.');
      setBusy(false);
    }
  }

  return (
    <div className="page admin">
      <AdminHeader active="requests" viewedAt={req?.viewedAt} />
      <div className="edit-head">
        <a className="icon-btn" href="/admin/requests" aria-label="접수함으로">
          <Icon name="chevronLeft" size={24} />
        </a>
        <h1>접수 상세</h1>
      </div>
      {loading && !req ? (
        <p className="empty">불러오는 중…</p>
      ) : error || !req ? (
        <div className="empty-state">
          <p>{error ?? '접수를 찾을 수 없어요. 삭제되었거나 없는 접수예요.'}</p>
          <a className="btn btn-navy" href="/admin/requests">
            접수함으로
          </a>
        </div>
      ) : (
        <div className="section request-detail">
          <div className="inbox-row-top">
            <span className={`badge kind-${req.kind}`}>{REQUEST_KIND_LABEL[req.kind]}</span>
            <StatusBadge request={req} />
          </div>
          <dl className="kv">
            <div>
              <dt>현장</dt>
              <dd>{siteName}</dd>
            </div>
            <div>
              <dt>타입</dt>
              <dd>{typeLabel(byId, req)}</dd>
            </div>
            <div>
              <dt>이름</dt>
              <dd>{req.customerName}</dd>
            </div>
            <div>
              <dt>연락처</dt>
              <dd>{req.customerPhone}</dd>
            </div>
            <div>
              <dt>방문일시</dt>
              <dd>{req.preferredAt ? formatKstFull(req.preferredAt) : '미입력'}</dd>
            </div>
            <div>
              <dt>문의 내용</dt>
              <dd className="pre">{req.note || '미입력'}</dd>
            </div>
            <div>
              <dt>접수 경로</dt>
              <dd>{REQUEST_SOURCE_LABEL[req.source]}</dd>
            </div>
            <div>
              <dt>접수 시각</dt>
              <dd>{formatKst(req.createdAt)}</dd>
            </div>
          </dl>

          {/* 2 × 2 layout. Call / text / copy never change the status or the record. */}
          <div className="request-actions">
            <a className="btn btn-action" href={telHref(req.customerPhone)}>
              <Icon name="phone" size={18} /> 전화하기
            </a>
            <a className="btn btn-action" href={smsHref(req.customerPhone)}>
              <Icon name="message" size={18} /> 문자 보내기
            </a>
            <button className="btn btn-action" onClick={copy}>
              <Icon name="copy" size={18} /> 복사하기
            </button>
            <button className="btn btn-action btn-action-danger" onClick={() => setConfirmDelete(true)} disabled={busy || !req.canSoftDelete}>
              <Icon name="trash" size={18} /> 접수 삭제
            </button>
          </div>
          {!req.canSoftDelete && <p className="field-hint">접수 삭제는 DB 변경(20261202 마이그레이션)을 적용한 뒤 사용할 수 있어요.</p>}
          {copyFallback && (
            <div className="copy-fallback">
              <p className="field-hint">자동 복사가 막혀 있어요. 아래 내용을 길게 눌러 직접 복사해 주세요.</p>
              <textarea ref={fallbackRef} readOnly rows={5} value={copyFallback} onFocus={(e) => e.currentTarget.select()} />
            </div>
          )}
          {data?.readError && <p className="form-error" role="alert">{data.readError}</p>}
          {actionError && (
            <p className="form-error" role="alert">
              {actionError}
            </p>
          )}
        </div>
      )}
      {confirmDelete && (
        <ConfirmDialog title="접수 삭제" message="이 접수를 삭제할까요?" confirmLabel="삭제" danger onCancel={() => setConfirmDelete(false)} onConfirm={remove} />
      )}
    </div>
  );
}
