import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from '../../components/Feedback';
import { Icon } from '../../components/Icon';
import { youtubeId } from '../../components/Shorts';
import { backend, } from '../../data';
import { newUuid } from '../../data/backend';
import { imageLabel, prepareImage } from '../../lib/image';
import { externalHttpUrl } from '../../lib/url';
import { navigate } from '../../router';
import { REGIONS, SALE_STATUSES, SALE_TYPES, type Site, type SitePlanImage, type SiteType } from '../../types';
import { AdminHeader } from './AdminLayout';

type Errors = Partial<Record<'name' | 'region' | 'heroImage' | 'types' | 'shorts' | 'blogUrl', string>>;

const OVERVIEW_TEMPLATE = ['사업명', '소재지', '세대수', '동 수', '층수', '입주 예정'];

function emptySite(): Site {
  return {
    id: newUuid(),
    name: '',
    region: '',
    address: '',
    saleType: '아파트',
    status: '분양중',
    heroImage: '',
    blogUrl: '',
    summary: '',
    overview: OVERVIEW_TEMPLATE.map((label) => ({ label, value: '' })),
    location: '',
    locationImages: [],
    sitePlanImage: '',
    sitePlans: [],
    price: '',
    pricePublic: true,
    benefits: '',
    shorts: [],
    published: false,
    sortOrder: 0, // new sites go to the top of the home order
    createdAt: new Date().toISOString(),
    types: [],
  };
}

function emptyType(siteId: string, sortOrder: number): SiteType {
  return { id: newUuid(), siteId, label: '', active: true, sortOrder, area: '', planImage: '', description: '', price: '' };
}

function validate(s: Site): Errors {
  const e: Errors = {};
  if (!s.name.trim()) e.name = '현장명을 입력해 주세요.';
  if (!s.region) e.region = '지역을 선택해 주세요.';
  if (s.published && !s.heroImage) e.heroImage = '공개하려면 대표 사진을 등록해 주세요.';
  const labels = s.types.map((t) => t.label.trim().toLowerCase());
  if (labels.some((l) => !l)) e.types = '타입 이름을 입력해 주세요. 필요 없는 타입은 삭제하세요.';
  else if (new Set(labels).size !== labels.length) e.types = '같은 이름의 타입이 있어요. 타입은 한 번만 등록해 주세요.';
  if (s.shorts.some((sh) => sh.url.trim() && !youtubeId(sh.url.trim()))) e.shorts = '유튜브 영상 주소를 확인해 주세요. 쇼츠(youtube.com/shorts/...)와 일반 영상(youtube.com/watch?v=..., youtu.be/...) 모두 돼요.';
  if (s.blogUrl.trim() && !externalHttpUrl(s.blogUrl)) e.blogUrl = 'https://로 시작하는 블로그 글 주소를 입력해 주세요.';
  return e;
}

function ImagePicker({ siteId, value, label, onChange, invalid, compact }: { siteId: string; value: string; label: string; onChange: (v: string) => void; invalid?: boolean; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await backend.uploadImage(siteId, await prepareImage(file)));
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
        <button type="button" className="btn btn-sm" onClick={() => input.current?.click()} disabled={busy}>
          <Icon name="upload" size={14} /> {busy ? '올리는 중…' : value ? '이미지 변경' : '이미지 선택'}
        </button>
      </div>
      {value && (
        <button type="button" className="icon-btn remove" aria-label={`${label} 삭제`} onClick={() => onChange('')}>
          <Icon name="x" size={16} />
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

/**
 * '+ 이미지 추가' button. Pressing it opens one empty image slot; only an uploaded image is passed to onAdd, so an
 * opened slot without a file never becomes a saved item.
 */
function AddImageSlot({ siteId, label, onAdd }: { siteId: string; label: string; onAdd: (image: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="add-btn" onClick={() => setOpen(true)}>
        <Icon name="plus" size={16} /> 이미지 추가
      </button>
    );
  }
  return (
    <div className="add-image-slot">
      <ImagePicker
        siteId={siteId}
        value=""
        label={label}
        compact
        onChange={(v) => {
          if (!v) return;
          onAdd(v);
          setOpen(false);
        }}
      />
      <button type="button" className="icon-btn remove" aria-label={`${label} 추가 취소`} onClick={() => setOpen(false)}>
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}

/** 단지배치도 list: each image has its own preview / 교체 / 삭제 and optional title; '+ 이미지 추가' appends. */
function SitePlansEditor({ siteId, plans, onChange }: { siteId: string; plans: SitePlanImage[]; onChange: (update: (prev: SitePlanImage[]) => SitePlanImage[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // Updates apply to the latest list (uploads finish later), so one image's change never touches the others.
  const update = (id: string, patch: Partial<SitePlanImage>) => onChange((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const remove = (id: string) => onChange((prev) => prev.filter((p) => p.id !== id));
  async function add(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const image = await backend.uploadImage(siteId, await prepareImage(file));
      onChange((prev) => [...prev, { id: newUuid(), image, title: '' }]);
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <>
      {plans.map((p, i) => (
        <div className="type-edit site-plan-edit" key={p.id}>
          <div className="type-edit-head">
            <input
              value={p.title}
              placeholder="제목 (선택) 예: 전체 배치도, 동별 배치도, 조경 배치도"
              aria-label={`단지배치도 ${i + 1} 제목`}
              maxLength={40}
              onChange={(e) => update(p.id, { title: e.target.value })}
            />
            <button type="button" className="icon-btn" aria-label={`단지배치도 ${i + 1} 삭제`} onClick={() => remove(p.id)}>
              <Icon name="trash" size={16} />
            </button>
          </div>
          <ImagePicker siteId={siteId} value={p.image} label={p.title || `단지배치도 ${i + 1}`} compact onChange={(v) => (v ? update(p.id, { image: v }) : remove(p.id))} />
        </div>
      ))}
      <button type="button" className="add-btn" onClick={() => input.current?.click()} disabled={busy}>
        <Icon name="plus" size={16} /> {busy ? '올리는 중…' : '이미지 추가'}
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => add(e.target.files?.[0])} />
    </>
  );
}

/** Wraps a control in a <label> so tapping the label focuses it; `plain` for multi-control fields. */
function Field({ label, required, error, children, hint, plain }: { label: string; required?: boolean; error?: string; children: ReactNode; hint?: string; plain?: boolean }) {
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

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="form-card">
      <h2>{title}</h2>
      {hint && <p className="field-hint">{hint}</p>}
      {children}
    </section>
  );
}

export function AdminSiteEdit({ id, embedded = false, onSaved }: { id?: string; embedded?: boolean; onSaved?: (siteId: string) => void }) {
  const isNew = !id;
  const [site, setSite] = useState<Site | null>(isNew ? emptySite() : null);
  const [savedTypeIds, setSavedTypeIds] = useState<string[]>([]);
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    backend.adminGetSite(id).then(
      (s) => {
        if (!s) return setLoadError('현장을 찾을 수 없어요.');
        setSite(structuredClone(s));
        setSavedTypeIds(s.types.map((t) => t.id));
      },
      (e: Error) => setLoadError(e.message),
    );
  }, [id]);

  if (loadError || !site) {
    return (
      <div className={embedded ? "admin-pane" : "page admin"}>
        {!embedded && <AdminHeader active="sites" />}
        {loadError ? (
          <div className="empty-state">
            <p>{loadError}</p>
            <a className="btn btn-navy" href="/admin">
              목록으로
            </a>
          </div>
        ) : (
          <p className="empty">불러오는 중…</p>
        )}
      </div>
    );
  }

  const s = site;
  const set = <K extends keyof Site>(k: K, v: Site[K]) => setSite({ ...s, [k]: v });
  const setType = (i: number, patch: Partial<SiteType>) => set('types', s.types.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const moveType = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= s.types.length) return;
    const next = s.types.slice();
    [next[i], next[j]] = [next[j], next[i]];
    set('types', next);
  };

  async function save() {
    if (saving) return;
    const e = validate(s);
    setErrors(e);
    if (Object.keys(e).length) {
      toast('입력 항목을 확인해 주세요');
      requestAnimationFrame(() => document.querySelector('.has-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    setSaving(true);
    const clean: Site = {
      ...s,
      name: s.name.trim(),
      address: s.address.trim(),
      summary: s.summary.trim(),
      blogUrl: externalHttpUrl(s.blogUrl) ?? '',
      overview: s.overview.map((o) => ({ label: o.label.trim(), value: o.value.trim() })).filter((o) => o.label && o.value),
      shorts: s.shorts.filter((sh) => sh.url.trim()).map((sh) => ({ ...sh, url: sh.url.trim(), title: sh.title.trim() || `${s.name.trim()} 영상` })),
      types: s.types.map((t, i) => ({ ...t, label: t.label.trim(), area: t.area.trim(), description: t.description.trim(), price: t.price.trim(), sortOrder: i + 1 })),
      // 단지배치도: keep registration order; the legacy single-image column mirrors the first image.
      sitePlans: s.sitePlans.filter((p) => p.image).map((p) => ({ ...p, title: p.title.trim() })),
      sitePlanImage: s.sitePlans.find((p) => p.image)?.image ?? '',
    };
    const removed = savedTypeIds.filter((tid) => !clean.types.some((t) => t.id === tid));
    try {
      const { deactivatedTypes, sitePlansSaved } = await backend.adminSaveSite(clean, removed);
      toast(
        sitePlansSaved === false && clean.sitePlans.length > 1
          ? '저장했어요. 단지배치도는 DB 변경(20261206) 적용 전이라 첫 번째 이미지만 저장됐어요.'
          : deactivatedTypes.length
            ? `저장했어요. 접수 이력이 있는 타입 ${deactivatedTypes.length}개는 삭제 대신 비활성으로 바꿨어요.`
            : '저장했어요',
      );
      if (onSaved) onSaved(clean.id);
      else navigate('/admin');
    } catch (err) {
      toast(err instanceof Error ? err.message : '저장하지 못했어요.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={embedded ? "admin-pane has-save-bar" : "page admin has-save-bar"}>
      {!embedded && <AdminHeader active="sites" />}
      <div className="edit-head">
        <a className="icon-btn" href="/admin" aria-label="목록으로">
          <Icon name="chevronLeft" size={24} />
        </a>
        <h1>{isNew ? '현장 추가' : '현장 수정'}</h1>
      </div>

      <form className="edit-form" onSubmit={(e) => e.preventDefault()} noValidate>
        <Card title="기본 정보">
          <Field label="현장명" required error={errors.name}>
            <input value={s.name} onChange={(e) => set('name', e.target.value)} maxLength={120} aria-invalid={Boolean(errors.name)} />
          </Field>
          <div className="field-grid">
            <Field label="지역" required error={errors.region}>
              <select value={s.region} onChange={(e) => set('region', e.target.value)} aria-invalid={Boolean(errors.region)}>
                <option value="">선택</option>
                {REGIONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="분양 상태">
              <select value={s.status} onChange={(e) => set('status', e.target.value as Site['status'])}>
                {SALE_STATUSES.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="분양 유형">
              <select value={s.saleType} onChange={(e) => set('saleType', e.target.value)}>
                {SALE_TYPES.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="주소" hint="홈 카드에는 앞부분(시·구·동)만 보여요.">
            <div className="input-icon">
              <Icon name="pin" size={18} />
              <input value={s.address} onChange={(e) => set('address', e.target.value)} placeholder="예) 경기도 김포시 고촌읍 ..." />
            </div>
          </Field>
          <Field label="한 줄 소개" hint="상세 화면 제목 아래에 보여요. 비워도 돼요.">
            <input value={s.summary} onChange={(e) => set('summary', e.target.value)} maxLength={80} />
          </Field>
          <Field label="대표 사진" plain error={errors.heroImage}>
            <ImagePicker siteId={s.id} value={s.heroImage} label="대표 사진" onChange={(v) => set('heroImage', v)} invalid={Boolean(errors.heroImage)} />
          </Field>
        </Card>

        <Card title="사업개요" hint="값을 비운 항목은 고객 화면에 나오지 않아요.">
          {s.overview.map((o, i) => (
            <div className="kv-edit" key={i}>
              <input value={o.label} aria-label="항목 이름" onChange={(e) => set('overview', s.overview.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <input value={o.value} aria-label={`${o.label || '항목'} 값`} onChange={(e) => set('overview', s.overview.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
              <button type="button" className="icon-btn" aria-label="항목 삭제" onClick={() => set('overview', s.overview.filter((_, j) => j !== i))}>
                <Icon name="x" size={16} />
              </button>
            </div>
          ))}
          <button type="button" className="add-btn" onClick={() => set('overview', [...s.overview, { label: '', value: '' }])}>
            <Icon name="plus" size={16} /> 항목 추가
          </button>
        </Card>

        <Card title="입지환경">
          <Field label="교통·교육·생활 편의" hint="한 줄에 하나씩 적어 주세요.">
            <textarea rows={4} value={s.location} onChange={(e) => set('location', e.target.value)} />
          </Field>
          <div className="field">
            <span className="field-label">입지 이미지</span>
            {s.locationImages.map((src, i) => (
              <ImagePicker key={i} siteId={s.id} value={src} label={`입지 이미지 ${i + 1}`} compact onChange={(v) => set('locationImages', v ? s.locationImages.map((x, j) => (j === i ? v : x)) : s.locationImages.filter((_, j) => j !== i))} />
            ))}
            <AddImageSlot siteId={s.id} label="입지 이미지" onAdd={(v) => setSite((prev) => (prev ? { ...prev, locationImages: [...prev.locationImages, v] } : prev))} />
          </div>
        </Card>

        <Card title="단지배치도" hint="여러 장을 올릴 수 있어요. 고객 화면에는 등록한 순서대로 보이고, 눌러서 크게 볼 수 있어요. 제목은 입력한 이미지에만 표시돼요.">
          <SitePlansEditor siteId={s.id} plans={s.sitePlans} onChange={(fn) => setSite((prev) => (prev ? { ...prev, sitePlans: fn(prev.sitePlans) } : prev))} />
        </Card>

        <Card title="평형 타입" hint="여기서 한 번만 등록하면 평면도, 타입별 분양가, 방문예약 폼에 함께 쓰여요. 비활성 타입은 고객 화면과 폼에서 빠져요.">
          {errors.types && <p className="field-error has-error">{errors.types}</p>}
          {s.types.map((t, i) => (
            <div className={`type-edit ${t.active ? '' : 'inactive'}`} key={t.id}>
              <div className="type-edit-head">
                <input className="type-label" value={t.label} placeholder="타입 이름 (예: 84A)" aria-label="타입 이름" maxLength={60} onChange={(e) => setType(i, { label: e.target.value })} />
                <button type="button" className="icon-btn" aria-label="위로" disabled={i === 0} onClick={() => moveType(i, -1)}>
                  <Icon name="arrowUp" size={16} />
                </button>
                <button type="button" className="icon-btn" aria-label="아래로" disabled={i === s.types.length - 1} onClick={() => moveType(i, 1)}>
                  <Icon name="arrowDown" size={16} />
                </button>
                <button type="button" className="icon-btn" aria-label={`${t.label || '타입'} 삭제`} onClick={() => set('types', s.types.filter((_, j) => j !== i))}>
                  <Icon name="trash" size={16} />
                </button>
              </div>
              <input value={t.area} placeholder="면적 (예: 전용 84.97㎡)" aria-label="면적" onChange={(e) => setType(i, { area: e.target.value })} />
              <ImagePicker siteId={s.id} value={t.planImage} label={`${t.label || '타입'} 평면도`} compact onChange={(v) => setType(i, { planImage: v })} />
              <input value={t.description} placeholder="평면 설명 (선택)" aria-label="평면 설명" onChange={(e) => setType(i, { description: e.target.value })} />
              <input value={t.price} placeholder="타입별 분양가 (선택)" aria-label="타입별 분양가" onChange={(e) => setType(i, { price: e.target.value })} />
              <label className="check">
                <input type="checkbox" checked={t.active} onChange={(e) => setType(i, { active: e.target.checked })} />
                고객 화면에 사용 (활성)
              </label>
            </div>
          ))}
          <button type="button" className="add-btn" onClick={() => set('types', [...s.types, emptyType(s.id, s.types.length + 1)])}>
            <Icon name="plus" size={16} /> 타입 추가
          </button>
          {savedTypeIds.length > 0 && <p className="field-hint">접수 이력이 있는 타입을 삭제하면 이력을 지키기 위해 비활성으로 바뀌어요.</p>}
        </Card>

        <Card title="분양가·혜택" hint="입력하지 않은 가격이나 혜택은 고객 화면에 나오지 않아요.">
          <Field label="분양가 안내">
            <textarea rows={2} value={s.price} onChange={(e) => set('price', e.target.value)} placeholder="예) 3억 5천만원대부터" />
          </Field>
          <label className="check">
            <input type="checkbox" checked={s.pricePublic} onChange={(e) => set('pricePublic', e.target.checked)} />
            분양가 공개 (끄면 분양가와 타입별 분양가를 모두 숨겨요)
          </label>
          <Field label="혜택" hint="한 줄에 하나씩 적어 주세요.">
            <textarea rows={3} value={s.benefits} onChange={(e) => set('benefits', e.target.value)} />
          </Field>
        </Card>

        <Card title="현장 영상" hint="유튜브 쇼츠와 일반 유튜브 영상(분양사·건설사 광고 등)을 모두 넣을 수 있어요. 쇼츠는 세로, 일반 영상은 가로로 보여요. 없으면 비워 두세요. 고객 화면에서 영상 영역이 통째로 빠져요.">
          {errors.shorts && <p className="field-error has-error">{errors.shorts}</p>}
          {s.shorts.map((sh, i) => (
            <div className="short-edit" key={sh.id}>
              <div className="plan-edit-row">
                <input value={sh.title} placeholder="제목 (예: 거실 미리보기)" aria-label="영상 제목" onChange={(e) => set('shorts', s.shorts.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <button type="button" className="icon-btn" aria-label="영상 삭제" onClick={() => set('shorts', s.shorts.filter((_, j) => j !== i))}>
                  <Icon name="trash" size={16} />
                </button>
              </div>
              <input type="url" inputMode="url" value={sh.url} placeholder="유튜브 영상 URL (쇼츠 또는 일반 영상)" aria-label="유튜브 영상 URL" onChange={(e) => set('shorts', s.shorts.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            </div>
          ))}
          <button type="button" className="add-btn" onClick={() => set('shorts', [...s.shorts, { id: newUuid(), title: '', url: '' }])}>
            <Icon name="plus" size={16} /> 영상 추가
          </button>
        </Card>

        <Card title="블로그 글">
          <Field label="현장 블로그 글 주소" error={errors.blogUrl} hint="입력하면 상세 화면 아래에 '블로그에서 현장 안내 보기' 버튼이 생겨요. 홈의 블로그 채널과는 별도예요.">
            <input type="url" inputMode="url" value={s.blogUrl} onChange={(e) => set('blogUrl', e.target.value)} placeholder="https://blog.naver.com/..." aria-invalid={Boolean(errors.blogUrl)} />
          </Field>
        </Card>

        <Card title="공개 상태">
          <div className="radio-row" role="radiogroup" aria-label="공개 상태">
            <label className="radio">
              <input type="radio" name="published" checked={s.published} onChange={() => set('published', true)} /> 공개
            </label>
            <label className="radio">
              <input type="radio" name="published" checked={!s.published} onChange={() => set('published', false)} /> 비공개
            </label>
          </div>
        </Card>
      </form>

      <div className="save-bar">
        <button className="btn btn-navy" onClick={save} disabled={saving}>
          {saving ? '저장 중…' : '저장하기'}
        </button>
        <a className="btn btn-outline" href="/admin">
          취소
        </a>
      </div>
    </div>
  );
}
