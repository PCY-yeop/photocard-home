import { useState, type FormEvent } from 'react';
import { toast } from '../../components/Feedback';
import { Icon } from '../../components/Icon';
import { backend } from '../../data';
import { useAsync } from '../../data/useData';
import { kstDate, kstToIso, VISIT_SLOTS } from '../../lib/kst';
import { formatPhoneInput, normalizeMobile } from '../../lib/phone';
import { navigate } from '../../router';
import { REQUEST_STATUS_LABEL, type RequestStatus } from '../../types';
import { AdminHeader } from './AdminLayout';

type Errors = Partial<Record<'site' | 'name' | 'phone' | 'date' | 'time' | 'consent' | 'submit', string>>;

/** 전화·문자로 받은 접수를 관리자가 직접 입력. SMS 알림은 만들지 않아요. */
export function AdminRequestNew() {
  const { data: sites = [], loading } = useAsync(() => backend.adminListSites(), []);
  const [siteId, setSiteId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [kind, setKind] = useState<'visit' | 'consultation'>('visit');
  const [source, setSource] = useState<'phone' | 'sms'>('phone');
  const [status, setStatus] = useState<RequestStatus>('new');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(kstDate());
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const site = sites.find((s) => s.id === siteId);
  const statuses: RequestStatus[] = kind === 'visit' ? ['new', 'contacted', 'confirmed', 'closed'] : ['new', 'contacted', 'closed'];

  function validate(): Errors {
    const e: Errors = {};
    if (!siteId) e.site = '현장을 선택해 주세요.';
    if (!name.trim()) e.name = '이름을 입력해 주세요.';
    // Phone/SMS customers may call from a landline, so accept any 8–15 digit number here.
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) e.phone = '연락처를 확인해 주세요.';
    if (kind === 'visit') {
      if (!date) e.date = '방문 날짜를 입력해 주세요.';
      if (!time) e.time = '방문 시간을 선택해 주세요.';
    }
    if (!consent) e.consent = '고객에게 개인정보 수집·이용 동의를 받았는지 확인해 주세요.';
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (saving) return;
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const id = await backend.adminCreateRequest({
        siteId,
        typeId: typeId || null,
        kind,
        source,
        status: kind !== 'visit' && status === 'confirmed' ? 'new' : status,
        customerName: name.trim(),
        customerPhone: normalizeMobile(phone) ?? phone.trim(),
        preferredAt: kind === 'visit' ? kstToIso(date, time) : null,
        note: note.trim(),
        contactConsent: true,
      });
      toast('접수를 추가했어요');
      navigate(`/admin/requests/${id}`, { replace: true });
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : '추가하지 못했어요.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page admin has-save-bar">
      <AdminHeader active="requests" />
      <div className="edit-head">
        <a className="icon-btn" href="/admin/requests" aria-label="접수함으로">
          <Icon name="chevronLeft" size={24} />
        </a>
        <h1>접수 직접 추가</h1>
      </div>
      <form className="edit-form narrow-form" onSubmit={submit} noValidate>
        <p className="field-hint">전화나 문자로 받은 방문예약·문의를 기록해요. 직접 추가한 접수는 관리자 SMS 알림을 보내지 않아요.</p>

        <div className="field-grid two">
          <label className="field">
            <span className="field-label">접수 경로</span>
            <select value={source} onChange={(e) => setSource(e.target.value as 'phone' | 'sms')}>
              <option value="phone">전화</option>
              <option value="sms">문자</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">요청 종류</span>
            <select
              value={kind}
              onChange={(e) => {
                const k = e.target.value as 'visit' | 'consultation';
                setKind(k);
                if (k !== 'visit' && status === 'confirmed') setStatus('new');
              }}
            >
              <option value="visit">방문예약</option>
              <option value="consultation">방문 문의</option>
            </select>
          </label>
        </div>

        <label className={`field ${errors.site ? 'has-error' : ''}`}>
          <span className="field-label">
            현장 <b>*</b>
          </span>
          <select
            value={siteId}
            onChange={(e) => {
              setSiteId(e.target.value);
              setTypeId('');
            }}
            disabled={loading}
          >
            <option value="">{loading ? '불러오는 중…' : '선택'}</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.published ? '' : ' (비공개)'}
              </option>
            ))}
          </select>
          {errors.site && <span className="field-error">{errors.site}</span>}
        </label>

        {site && (
          <fieldset className="group">
            <legend>관심 타입</legend>
            <div className="chip-row">
              {site.types
                .filter((t) => t.active)
                .map((t) => (
                  <button type="button" key={t.id} className={`chip ${typeId === t.id ? 'chip-on' : ''}`} aria-pressed={typeId === t.id} onClick={() => setTypeId(t.id)}>
                    {t.label}
                  </button>
                ))}
              <button type="button" className={`chip ${typeId === '' ? 'chip-on' : ''}`} aria-pressed={typeId === ''} onClick={() => setTypeId('')}>
                미정
              </button>
            </div>
          </fieldset>
        )}

        <div className="field-grid two">
          <label className={`field ${errors.name ? 'has-error' : ''}`}>
            <span className="field-label">
              이름 <b>*</b>
            </span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </label>
          <label className={`field ${errors.phone ? 'has-error' : ''}`}>
            <span className="field-label">
              연락처 <b>*</b>
            </span>
            <input type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(formatPhoneInput(e.target.value))} placeholder="010-1234-5678" />
            {errors.phone && <span className="field-error">{errors.phone}</span>}
          </label>
        </div>

        {kind === 'visit' && (
          <div className="field-grid two">
            <label className={`field ${errors.date ? 'has-error' : ''}`}>
              <span className="field-label">
                방문 날짜 <b>*</b>
              </span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              {errors.date && <span className="field-error">{errors.date}</span>}
            </label>
            <label className={`field ${errors.time ? 'has-error' : ''}`}>
              <span className="field-label">
                방문 시간 <b>*</b>
              </span>
              <select value={time} onChange={(e) => setTime(e.target.value)}>
                <option value="">선택</option>
                {VISIT_SLOTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {errors.time && <span className="field-error">{errors.time}</span>}
            </label>
          </div>
        )}

        <label className="field">
          <span className="field-label">처리 상태</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as RequestStatus)}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {REQUEST_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <span className="field-hint">통화 중에 예약을 잡았다면 바로 '예약 확정'으로 저장할 수 있어요.</span>
        </label>

        <label className="field">
          <span className="field-label">메모</span>
          <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="통화 내용, 요청 사항 등" />
        </label>

        <div className={`consent ${errors.consent ? 'has-error' : ''}`}>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              고객에게 개인정보 수집·이용 동의를 받았어요 <b>*</b>
            </span>
          </label>
          {errors.consent && <span className="field-error">{errors.consent}</span>}
        </div>
        {errors.submit && (
          <p className="form-error" role="alert">
            {errors.submit}
          </p>
        )}
      </form>
      <div className="save-bar">
        <button className="btn btn-navy" onClick={submit} disabled={saving}>
          {saving ? '저장 중…' : '접수 추가'}
        </button>
        <a className="btn btn-outline" href="/admin/requests">
          취소
        </a>
      </div>
    </div>
  );
}
