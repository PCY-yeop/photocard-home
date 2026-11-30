import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog, toast } from '../../components/Feedback';
import { StudioHeader } from '../../components/Header';
import { Icon } from '../../components/Icon';
import { youtubeId } from '../../components/Shorts';
import { emptySite, newId, repo } from '../../data/repository';
import { fileToDataUrl, imageLabel } from '../../lib/image';
import { navigate } from '../../router';
import { REGIONS, SALE_STATUSES, SALE_TYPES, type Site } from '../../types';

type Errors = Partial<Record<'name' | 'address' | 'heroImage' | 'contactPhone' | 'visitPhone' | 'shorts', string>>;

const PHONE_RE = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;

function validate(s: Site): Errors {
  const e: Errors = {};
  if (!s.name.trim()) e.name = '현장명을 입력하세요.';
  if (!s.address.trim()) e.address = '주소를 입력하세요.';
  if (!s.heroImage) e.heroImage = '대표 이미지를 등록하세요.';
  if (!PHONE_RE.test(s.contactPhone.trim())) e.contactPhone = '예) 02-1234-5678';
  if (!PHONE_RE.test(s.visitPhone.trim())) e.visitPhone = '예) 010-1234-5678';
  if (s.shorts.some((sh) => sh.url.trim() && !/^https?:\/\//.test(sh.url.trim()))) e.shorts = 'http(s)://로 시작하는 주소를 입력하세요.';
  return e;
}

function ImagePicker({ value, label, onChange, invalid, compact }: { value: string; label: string; onChange: (v: string) => void; invalid?: boolean; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await fileToDataUrl(file));
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <div className={`image-picker ${invalid ? 'invalid' : ''} ${compact ? 'compact' : ''}`}>
      <div className="image-preview">{value ? <img src={value} alt="" /> : <Icon name="upload" size={22} />}</div>
      <div className="image-meta">
        <span className="file-name">{value ? imageLabel(value, label) : '등록된 이미지 없음'}</span>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => input.current?.click()} disabled={busy}>
          <Icon name="upload" size={14} /> {busy ? '처리 중…' : value ? '이미지 변경' : '이미지 선택'}
        </button>
      </div>
      {value && (
        <button type="button" className="icon-btn remove" aria-label="이미지 삭제" onClick={() => onChange('')}>
          <Icon name="x" size={16} />
        </button>
      )}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

/** Wraps a control in a <label> so tapping the label focuses it; `plain` for multi-control fields. */
function Field({ label, required, error, children, hint, plain }: { label: string; required?: boolean; error?: string; children: React.ReactNode; hint?: string; plain?: boolean }) {
  const Tag = plain ? 'div' : 'label';
  return (
    <Tag className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">
        {label}
        {required && <b aria-hidden="true"> *</b>}
      </span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </Tag>
  );
}

export function StudioEdit({ id }: { id?: string }) {
  const isNew = !id;
  const [site, setSite] = useState<Site | null>(isNew ? emptySite() : null);
  const [missing, setMissing] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!id) return;
    repo.getSite(id).then((s) => (s ? setSite(structuredClone(s)) : setMissing(true)));
  }, [id]);

  if (missing)
    return (
      <div className="page studio">
        <StudioHeader />
        <div className="empty-state">
          <p>현장을 찾을 수 없습니다.</p>
          <a className="btn btn-primary" href="#/studio">목록으로</a>
        </div>
      </div>
    );
  if (!site) return <div className="page studio"><StudioHeader /><p className="empty">불러오는 중…</p></div>;

  const set = <K extends keyof Site>(k: K, v: Site[K]) => setSite({ ...site, [k]: v });

  async function save() {
    if (!site) return;
    const e = validate(site);
    setErrors(e);
    if (Object.keys(e).length) {
      toast('필수 항목을 확인해 주세요');
      requestAnimationFrame(() => document.querySelector('.has-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    setSaving(true);
    try {
      const clean: Site = {
        ...site,
        name: site.name.trim(),
        address: site.address.trim(),
        overview: site.overview.filter((o) => o.label.trim() || o.value.trim()),
        shorts: site.shorts.filter((sh) => sh.url.trim()).map((sh) => ({ ...sh, title: sh.title.trim() || `${site.name.trim()} 쇼츠` })),
        floorPlans: site.floorPlans.filter((p) => p.type.trim() || p.image),
      };
      await repo.saveSite(clean);
      toast(isNew ? '현장을 추가했습니다' : '저장했습니다');
      navigate('/studio');
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page studio has-save-bar">
      <StudioHeader />
      <div className="edit-head">
        <a href="#/studio" className="icon-btn" aria-label="목록으로">
          <Icon name="chevronLeft" size={24} />
        </a>
        <h1>{isNew ? '현장 추가' : '현장 수정'}</h1>
      </div>

      <form
        className="edit-form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        noValidate
      >
        <Field label="현장명" required error={errors.name}>
          <input value={site.name} onChange={(e) => set('name', e.target.value)} placeholder="예) 아르크스 김포하늘채" />
        </Field>

        <Field label="주소" required error={errors.address}>
          <div className="input-icon">
            <Icon name="search" size={18} />
            <input value={site.address} onChange={(e) => set('address', e.target.value)} placeholder="예) 경기도 김포시 양곡지구" />
          </div>
        </Field>

        <div className="field-grid">
          <Field label="지역">
            <select value={site.region} onChange={(e) => set('region', e.target.value as Site['region'])}>
              {REGIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="분양 유형">
            <select value={site.saleType} onChange={(e) => set('saleType', e.target.value as Site['saleType'])}>
              {SALE_TYPES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="분양 상태">
            <select value={site.status} onChange={(e) => set('status', e.target.value as Site['status'])}>
              {SALE_STATUSES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="한 줄 소개" hint="카드에 표시됩니다.">
          <input value={site.summary} onChange={(e) => set('summary', e.target.value)} placeholder="예) 호수공원 앞 숲세권 대단지" />
        </Field>

        <Field label="대표 이미지" required error={errors.heroImage} plain>
          <ImagePicker value={site.heroImage} label={`${site.name || '현장'}_대표.jpg`} onChange={(v) => set('heroImage', v)} invalid={!!errors.heroImage} />
        </Field>

        <fieldset className="group">
          <legend>사업개요</legend>
          {site.overview.map((o, i) => (
            <div className="kv-edit" key={i}>
              <input aria-label="항목" value={o.label} placeholder="항목 (예: 세대수)" onChange={(e) => set('overview', site.overview.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <input aria-label="내용" value={o.value} placeholder="내용" onChange={(e) => set('overview', site.overview.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
              <button type="button" className="icon-btn" aria-label="항목 삭제" onClick={() => set('overview', site.overview.filter((_, j) => j !== i))}>
                <Icon name="x" size={16} />
              </button>
            </div>
          ))}
          <button type="button" className="add-btn" onClick={() => set('overview', [...site.overview, { label: '', value: '' }])}>
            <Icon name="plus" size={16} /> 항목 추가
          </button>
        </fieldset>

        <Field label="입지환경" hint="한 줄에 하나씩 입력하면 목록으로 표시됩니다.">
          <textarea rows={4} value={site.location} onChange={(e) => set('location', e.target.value)} placeholder={'예) 지하철역 도보 10분\n초·중학교 도보 통학권'} />
        </Field>

        <fieldset className="group">
          <legend>평면도</legend>
          {site.floorPlans.map((p, i) => {
            const patch = (v: Partial<typeof p>) => set('floorPlans', site.floorPlans.map((x, j) => (j === i ? { ...x, ...v } : x)));
            return (
              <div className="plan-edit" key={p.id}>
                <div className="plan-edit-row">
                  <input aria-label="타입" value={p.type} placeholder="타입 (예: 84A)" onChange={(e) => patch({ type: e.target.value })} />
                  <input aria-label="면적" value={p.area} placeholder="면적 (예: 전용 84.98㎡)" onChange={(e) => patch({ area: e.target.value })} />
                  <button type="button" className="icon-btn" aria-label={`${p.type || '평면도'} 삭제`} onClick={() => set('floorPlans', site.floorPlans.filter((_, j) => j !== i))}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                <ImagePicker compact value={p.image} label={`${site.name || '현장'}_${p.type || '평면도'}.jpg`} onChange={(v) => patch({ image: v })} />
                <input aria-label="특징" value={p.description} placeholder="특징 (예: 4Bay 판상형)" onChange={(e) => patch({ description: e.target.value })} />
              </div>
            );
          })}
          <button type="button" className="add-btn" onClick={() => set('floorPlans', [...site.floorPlans, { id: newId('fp'), type: '', area: '', image: '', description: '' }])}>
            <Icon name="plus" size={16} /> 평면도 타입 추가
          </button>
        </fieldset>

        <Field label="분양가">
          <input value={site.price} onChange={(e) => set('price', e.target.value)} placeholder="예) 분양가 5억대부터" />
        </Field>
        <Field label="혜택" hint="한 줄에 하나씩 입력하세요.">
          <textarea rows={3} value={site.benefits} onChange={(e) => set('benefits', e.target.value)} placeholder={'예) 계약금 5%\n중도금 무이자'} />
        </Field>

        <fieldset className={`group ${errors.shorts ? 'has-error' : ''}`}>
          <legend>쇼츠 URL</legend>
          {site.shorts.map((sh, i) => {
            const patch = (v: Partial<typeof sh>) => set('shorts', site.shorts.map((x, j) => (j === i ? { ...x, ...v } : x)));
            const ok = !sh.url || youtubeId(sh.url);
            return (
              <div className="short-edit" key={sh.id}>
                <input aria-label="쇼츠 URL" type="url" inputMode="url" value={sh.url} placeholder="https://youtube.com/shorts/..." onChange={(e) => patch({ url: e.target.value })} />
                <div className="plan-edit-row">
                  <input aria-label="쇼츠 제목" value={sh.title} placeholder="제목 (선택)" onChange={(e) => patch({ title: e.target.value })} />
                  <button type="button" className="icon-btn" aria-label="쇼츠 삭제" onClick={() => set('shorts', site.shorts.filter((_, j) => j !== i))}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                {!ok && <span className="field-hint">YouTube 링크가 아니면 미리보기 대신 원본 링크로 열립니다.</span>}
              </div>
            );
          })}
          {errors.shorts && <span className="field-error">{errors.shorts}</span>}
          <button type="button" className="add-btn" onClick={() => set('shorts', [...site.shorts, { id: newId('sh'), title: '', url: '' }])}>
            <Icon name="plus" size={16} /> 쇼츠 추가
          </button>
        </fieldset>

        <Field label="상담 연락처" required error={errors.contactPhone} hint="공개 페이지의 '전화 상담' 버튼에 연결됩니다.">
          <div className="input-icon">
            <Icon name="phone" size={18} />
            <input type="tel" inputMode="tel" value={site.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="02-1234-5678" />
          </div>
        </Field>

        <Field label="방문예약 수신번호" required error={errors.visitPhone} hint="방문예약 알림을 받을 번호입니다. 공개되지 않습니다.">
          <div className="input-icon">
            <Icon name="phone" size={18} />
            <input type="tel" inputMode="tel" value={site.visitPhone} onChange={(e) => set('visitPhone', e.target.value)} placeholder="010-1234-5678" />
          </div>
        </Field>

        <Field label="공개 상태" required plain>
          <div className="radio-row" role="radiogroup">
            <label className="radio">
              <input type="radio" name="published" checked={site.published} onChange={() => set('published', true)} />
              <span>공개</span>
            </label>
            <label className="radio">
              <input type="radio" name="published" checked={!site.published} onChange={() => set('published', false)} />
              <span>비공개</span>
            </label>
          </div>
        </Field>

        <label className="check">
          <input type="checkbox" checked={site.featured} onChange={(e) => set('featured', e.target.checked)} />
          <span>홈 '추천 분양 현장'에 노출</span>
        </label>

        <div className="save-bar">
          <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
            {saving ? '저장 중…' : '저장하기'}
          </button>
          {isNew ? (
            <a className="btn btn-outline btn-lg" href="#/studio">
              취소
            </a>
          ) : (
            <button type="button" className="btn btn-outline btn-lg" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" size={18} /> 현장 삭제
            </button>
          )}
        </div>
      </form>

      {confirmDelete && (
        <ConfirmDialog
          title="현장 삭제"
          message={`'${site.name}' 현장을 삭제할까요? 삭제하면 공개 홈페이지에서도 사라집니다.`}
          confirmLabel="삭제"
          danger
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await repo.deleteSite(site.id);
            toast('현장을 삭제했습니다');
            navigate('/studio');
          }}
        />
      )}
    </div>
  );
}
