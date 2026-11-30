import { useEffect, useState } from 'react';
import { toast } from '../../components/Feedback';
import { Icon } from '../../components/Icon';
import { backend } from '../../data';
import { useAsync } from '../../data/useData';
import { formatKst } from '../../lib/kst';
import { useAutoRefresh } from '../../lib/useAutoRefresh';
import { telHref } from '../../config';
import { REQUEST_KIND_LABEL, REQUEST_SOURCE_LABEL, REQUEST_STATUS_LABEL, type CustomerRequest, type RequestKind, type RequestNotification, type RequestStatus, type Site } from '../../types';
import { AdminHeader } from './AdminLayout';

const STATUSES: RequestStatus[] = ['new', 'contacted', 'confirmed', 'closed'];
const NOTIFY_LABEL: Record<RequestNotification['status'], string> = { pending: '발송 대기', sending: '발송 중', sent: '발송 완료', failed: '발송 실패' };

function useSitesById() {
  const { data } = useAsync(() => backend.adminListSites(), []);
  const map = new Map<string, Site>();
  data?.forEach((s) => map.set(s.id, s));
  return { sites: data ?? [], byId: map };
}

function typeLabel(sites: Map<string, Site>, req: CustomerRequest) {
  if (!req.typeId) return '미정';
  return sites.get(req.siteId)?.types.find((t) => t.id === req.typeId)?.label ?? '(삭제된 타입)';
}

function StatusBadge({ status }: { status: RequestStatus }) {
  return <span className={`badge req-${status}`}>{REQUEST_STATUS_LABEL[status]}</span>;
}

export function AdminRequests() {
  const { data, error, loading, reload } = useAsync(() => backend.adminListRequests(), []);
  useAutoRefresh(reload); // new requests appear by themselves (every 20s and when the tab is reopened)
  const { sites, byId } = useSitesById();
  const [siteId, setSiteId] = useState('');
  const [kind, setKind] = useState<RequestKind | ''>('');
  const [status, setStatus] = useState<RequestStatus | ''>('');
  const all = data ?? [];
  const list = all.filter((r) => (!siteId || r.siteId === siteId) && (!kind || r.kind === kind) && (!status || r.status === status));
  const newCount = all.filter((r) => r.status === 'new').length;

  return (
    <div className="page admin">
      <AdminHeader active="requests" />
      <section className="studio-hero">
        <div>
          <h1>예약·문의 접수함</h1>
          <p>
            새 요청 <strong className="new-count">{newCount}</strong>건 · 전체 {all.length}건
          </p>
        </div>
        <div className="hero-actions">
          <button className="btn btn-sm" onClick={reload}>
            새로고침
          </button>
          <a className="btn btn-navy btn-sm-navy" href="/admin/requests/new">
            <Icon name="plus" size={16} /> 직접 추가
          </a>
        </div>
      </section>
      <div className="section inbox-filters">
        <select value={siteId} onChange={(e) => setSiteId(e.target.value)} aria-label="현장">
          <option value="">전체 현장</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value as RequestKind | '')} aria-label="요청 종류">
          <option value="">전체 종류</option>
          {(Object.keys(REQUEST_KIND_LABEL) as RequestKind[]).map((k) => (
            <option key={k} value={k}>
              {REQUEST_KIND_LABEL[k]}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as RequestStatus | '')} aria-label="상태">
          <option value="">전체 상태</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {REQUEST_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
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
          <p className="empty">{all.length ? '조건에 맞는 접수가 없어요.' : '아직 접수된 요청이 없어요.'}</p>
        ) : (
          <div className="inbox-list">
            {list.map((r) => (
              <a key={r.id} href={`/admin/requests/${r.id}`} className={`inbox-row ${r.status === 'new' ? 'is-new' : ''}`}>
                <div className="inbox-row-top">
                  <span className={`badge kind-${r.kind}`}>{REQUEST_KIND_LABEL[r.kind]}</span>
                  <StatusBadge status={r.status} />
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
  const { data: req, error, loading, reload } = useAsync(() => backend.adminGetRequest(id), [id]);
  const { byId } = useSitesById();
  const [notification, setNotification] = useState<RequestNotification | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (req?.kind === 'visit') backend.adminGetNotification(req.id).then(setNotification, () => setNotification(null));
  }, [req]);

  async function change(status: RequestStatus) {
    if (!req || busy || status === req.status) return;
    setBusy(true);
    try {
      await backend.adminUpdateRequestStatus(req.id, status);
      toast(`'${REQUEST_STATUS_LABEL[status]}'(으)로 바꿨어요`);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : '상태를 바꾸지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page admin">
      <AdminHeader active="requests" />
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
          <p>{error ?? '접수를 찾을 수 없어요.'}</p>
          <a className="btn btn-navy" href="/admin/requests">
            접수함으로
          </a>
        </div>
      ) : (
        <div className="section request-detail">
          <div className="inbox-row-top">
            <span className={`badge kind-${req.kind}`}>{REQUEST_KIND_LABEL[req.kind]}</span>
            <StatusBadge status={req.status} />
          </div>
          <dl className="kv">
            <div>
              <dt>현장</dt>
              <dd>{byId.get(req.siteId)?.name ?? '현장 정보 없음'}</dd>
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
              <dd>
                <a className="tel-link" href={telHref(req.customerPhone)}>
                  <Icon name="phone" size={14} /> {req.customerPhone}
                </a>
              </dd>
            </div>
            {req.preferredAt && (
              <div>
                <dt>희망 일시</dt>
                <dd>{formatKst(req.preferredAt)}</dd>
              </div>
            )}
            <div>
              <dt>문의 내용</dt>
              <dd className="pre">{req.note || '없음'}</dd>
            </div>
            <div>
              <dt>접수 경로</dt>
              <dd>{REQUEST_SOURCE_LABEL[req.source]}</dd>
            </div>
            <div>
              <dt>접수 시각</dt>
              <dd>{formatKst(req.createdAt)}</dd>
            </div>
            {req.kind === 'visit' && req.source === 'web' && (
              <div>
                <dt>SMS 알림</dt>
                <dd>{notification ? `${NOTIFY_LABEL[notification.status]}${notification.status === 'failed' && notification.lastError ? ` (${notification.lastError})` : ''}` : '기록 없음'}</dd>
              </div>
            )}
          </dl>
          <h2 className="sub-title">처리 상태</h2>
          <div className="status-buttons">
            {STATUSES.filter((st) => st !== 'confirmed' || req.kind === 'visit').map((st) => (
              <button key={st} className={`chip ${req.status === st ? 'chip-on' : ''}`} aria-pressed={req.status === st} disabled={busy} onClick={() => change(st)}>
                {REQUEST_STATUS_LABEL[st]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
