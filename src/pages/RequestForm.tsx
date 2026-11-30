import { useMemo, useState, type FormEvent } from 'react';
import { TopBar } from '../components/Header';
import { Icon } from '../components/Icon';
import { SiteImage, StatusBadge } from '../components/SiteCards';
import { backend } from '../data';
import { useAsync } from '../data/useData';
import { addDays, formatKst, kstDate, kstMinutes, kstToIso, VISIT_SLOTS } from '../lib/kst';
import { formatPhoneInput, normalizeMobile } from '../lib/phone';
import { goBack } from '../router';
import type { Site } from '../types';

type Kind = 'visit' | 'consultation';
type Errors = Partial<Record<'name' | 'phone' | 'date' | 'time' | 'consent' | 'note' | 'submit', string>>;

const UNDECIDED = '';

export function RequestForm({ siteId, kind, initialTypeId }: { siteId: string; kind: Kind; initialTypeId: string }) {
  const { data: site, loading, error } = useAsync(() => backend.getPublicSite(siteId), [siteId]);
  const back = () => goBack(`/sites/${siteId}`);
  const title = kind === 'visit' ? '방문예약 요청' : '방문 문의';

  if (loading || error || !site) {
    return (
      <div className="page">
        <TopBar back={back} />
        {loading ? (
          <p className="empty">불러오는 중…</p>
        ) : (
          <div className="empty-state">
            <h1>{error ? '현장 정보를 불러오지 못했어요' : '접수할 수 없는 현장이에요'}</h1>
            <a className="btn btn-navy" href="/">
              홈으로
            </a>
          </div>
        )}
      </div>
    );
  }
  return <Form site={site} kind={kind} title={title} initialTypeId={initialTypeId} back={back} />;
}

function Form({ site, kind, title, initialTypeId, back }: { site: Site; kind: Kind; title: string; initialTypeId: string; back: () => void }) {
  const [typeId, setTypeId] = useState(site.types.some((t) => t.id === initialTypeId) ? initialTypeId : UNDECIDED);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ preferredAt: string | null } | null>(null);

  const today = kstDate();
  const slots = useMemo(() => {
    if (date !== today) return VISIT_SLOTS;
    const now = kstMinutes();
    return VISIT_SLOTS.filter((s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) > now + 60);
  }, [date, today]);

  function validate(): Errors {
    const e: Errors = {};
    if (!name.trim()) e.name = '이름을 입력해 주세요.';
    else if (name.trim().length > 80) e.name = '이름은 80자까지 입력할 수 있어요.';
    if (!normalizeMobile(phone)) e.phone = '휴대폰 번호를 확인해 주세요. 예) 010-1234-5678';
    if (kind === 'visit') {
      if (!date) e.date = '희망 날짜를 선택해 주세요.';
      else if (date < today) e.date = '오늘 이후 날짜를 선택해 주세요.';
      if (!time) e.time = '희망 시간을 선택해 주세요.';
      else if (date && new Date(kstToIso(date, time)) <= new Date()) e.time = '지난 시간이에요. 다른 시간을 선택해 주세요.';
    }
    if (note.length > 1000) e.note = '문의 내용은 1,000자까지 입력할 수 있어요.';
    if (!consent) e.consent = '개인정보 수집·이용에 동의해 주세요.';
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (sending) return;
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector('.has-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    setSending(true);
    const preferredAt = kind === 'visit' ? kstToIso(date, time) : null;
    try {
      await backend.submitRequest({
        siteId: site.id,
        typeId: typeId || null,
        kind,
        customerName: name.trim(),
        customerPhone: normalizeMobile(phone)!,
        preferredAt,
        note: note.trim(),
        contactConsent: true,
      });
      setDone({ preferredAt });
      window.scrollTo(0, 0);
    } catch (err) {
      // Inputs stay as they are so the visitor can just try again.
      setErrors({ submit: err instanceof Error ? err.message : '접수에 실패했어요. 잠시 뒤 다시 시도해 주세요.' });
    } finally {
      setSending(false);
    }
  }

  const selectedType = site.types.find((t) => t.id === typeId);

  if (done) {
    return (
      <div className="page">
        <TopBar back={back} />
        <div className="done-box">
          <span className="done-icon">
            <Icon name="check" size={32} />
          </span>
          <h1>{kind === 'visit' ? '방문예약 요청이 접수됐어요' : '방문 문의가 접수됐어요'}</h1>
          {kind === 'visit' && <span className="badge badge-amber">요청 접수</span>}
          <p>
            {kind === 'visit'
              ? '담당자가 확인한 뒤 연락드려 예약을 확정해 드려요. 확정 전까지는 요청 접수 상태예요.'
              : '담당자가 확인한 뒤 남겨 주신 번호로 연락드릴게요.'}
          </p>
          <dl className="kv done-kv">
            <div>
              <dt>현장</dt>
              <dd>{site.name}</dd>
            </div>
            <div>
              <dt>타입</dt>
              <dd>{selectedType?.label ?? '미정'}</dd>
            </div>
            {done.preferredAt && (
              <div>
                <dt>희망 일시</dt>
                <dd>{formatKst(done.preferredAt)}</dd>
              </div>
            )}
          </dl>
          <a className="btn btn-navy btn-block" href={`/sites/${site.id}`}>
            현장 정보로 돌아가기
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="page has-save-bar">
      <TopBar back={back} />
      <form className="request-form" onSubmit={submit} noValidate>
        <h1 className="form-title">{title}</h1>
        <div className="form-site">
          <div className="form-site-img">
            <SiteImage src={site.heroImage} />
          </div>
          <div>
            <StatusBadge status={site.status} />
            <strong>{site.name}</strong>
            <span>{site.region}</span>
          </div>
        </div>

        <fieldset className="group">
          <legend>관심 타입</legend>
          <div className="chip-row">
            {site.types.map((t) => (
              <button type="button" key={t.id} className={`chip ${typeId === t.id ? 'chip-on' : ''}`} aria-pressed={typeId === t.id} onClick={() => setTypeId(t.id)}>
                {t.label}
              </button>
            ))}
            <button type="button" className={`chip ${typeId === UNDECIDED ? 'chip-on' : ''}`} aria-pressed={typeId === UNDECIDED} onClick={() => setTypeId(UNDECIDED)}>
              미정
            </button>
          </div>
        </fieldset>

        <label className={`field ${errors.name ? 'has-error' : ''}`}>
          <span className="field-label">
            이름 <b>*</b>
          </span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} aria-invalid={Boolean(errors.name)} />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </label>
        <label className={`field ${errors.phone ? 'has-error' : ''}`}>
          <span className="field-label">
            휴대폰 번호 <b>*</b>
          </span>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            placeholder="010-1234-5678"
            value={phone}
            onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
            aria-invalid={Boolean(errors.phone)}
          />
          {errors.phone && <span className="field-error">{errors.phone}</span>}
        </label>

        {kind === 'visit' && (
          <div className="field-pair">
            <label className={`field ${errors.date ? 'has-error' : ''}`}>
              <span className="field-label">
                희망 날짜 <b>*</b>
              </span>
              <input
                type="date"
                min={today}
                max={addDays(today, 90)}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setTime('');
                }}
                aria-invalid={Boolean(errors.date)}
              />
              {errors.date && <span className="field-error">{errors.date}</span>}
            </label>
            <label className={`field ${errors.time ? 'has-error' : ''}`}>
              <span className="field-label">
                희망 시간 <b>*</b>
              </span>
              <select value={time} onChange={(e) => setTime(e.target.value)} disabled={!date} aria-invalid={Boolean(errors.time)}>
                <option value="">{date ? (slots.length ? '선택' : '가능한 시간 없음') : '날짜 먼저'}</option>
                {slots.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {errors.time && <span className="field-error">{errors.time}</span>}
            </label>
            <p className="field-hint full">한국 시간 기준이에요.</p>
          </div>
        )}

        <label className={`field ${errors.note ? 'has-error' : ''}`}>
          <span className="field-label">문의 내용 (선택)</span>
          <textarea rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="궁금한 점을 남겨 주세요." />
          <span className="field-hint">{note.length} / 1,000</span>
          {errors.note && <span className="field-error">{errors.note}</span>}
        </label>

        <div className={`consent ${errors.consent ? 'has-error' : ''}`}>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              개인정보 수집·이용에 동의합니다 <b>*</b>
            </span>
          </label>
          <ul className="consent-detail">
            <li>수집 항목: 이름, 휴대폰 번호, 관심 타입, 희망 일시, 문의 내용</li>
            <li>이용 목적: 방문 문의·방문예약 상담 연락</li>
            <li>보유 기간: 상담 목적 달성 후 파기 (법령상 보관 의무가 있으면 그 기간까지)</li>
          </ul>
          {errors.consent && <span className="field-error">{errors.consent}</span>}
        </div>
        {errors.submit && (
          <p className="form-error" role="alert">
            {errors.submit} 입력한 내용은 그대로 남아 있어요.
          </p>
        )}
      </form>
      <div className="save-bar single">
        <button className={`btn ${kind === 'visit' ? 'btn-yellow' : 'btn-navy'}`} onClick={submit} disabled={sending}>
          {sending ? '보내는 중…' : kind === 'visit' ? '방문예약 요청하기' : '문의 보내기'}
        </button>
      </div>
    </div>
  );
}
