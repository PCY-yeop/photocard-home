import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sitePlansOf, type CustomerRequest, type RequestNotification, type Site, type SiteType } from '../types';
import { BackendError, type Backend } from './backend';

const BUCKET = 'njs-site-images';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function typeFromRow(r: Row): SiteType {
  return {
    id: r.id,
    siteId: r.site_id,
    label: r.label,
    active: r.active ?? true,
    sortOrder: r.sort_order ?? 0,
    area: r.area ?? '',
    planImage: r.plan_image ?? '',
    description: r.description ?? '',
    price: r.price ?? '',
  };
}

function siteFromRow(r: Row): Site {
  const types: SiteType[] = (r.njs_site_types ?? []).map(typeFromRow).sort((a: SiteType, b: SiteType) => a.sortOrder - b.sortOrder);
  return {
    id: r.id,
    name: r.name,
    region: r.region,
    address: r.address ?? '',
    saleType: r.sale_type ?? '',
    status: r.status,
    heroImage: r.hero_image ?? '',
    blogUrl: r.blog_url ?? '',
    summary: r.summary ?? '',
    overview: Array.isArray(r.overview) ? r.overview : [],
    location: r.location ?? '',
    locationImages: Array.isArray(r.location_images) ? r.location_images : [],
    sitePlanImage: r.site_plan_image ?? '',
    // Multi-image list (20261206); before that migration the single legacy image becomes the first item.
    sitePlans: sitePlansOf({ sitePlans: r.site_plans, sitePlanImage: r.site_plan_image }),
    price: r.price ?? '',
    pricePublic: r.price_public ?? true,
    benefits: r.benefits ?? '',
    shorts: Array.isArray(r.shorts) ? r.shorts : [],
    published: r.published,
    sortOrder: r.sort_order ?? 0,
    createdAt: r.created_at,
    types,
  };
}

function siteToRow(s: Site): Row {
  return {
    id: s.id,
    name: s.name,
    region: s.region,
    address: s.address,
    sale_type: s.saleType,
    status: s.status,
    hero_image: s.heroImage,
    blog_url: s.blogUrl,
    summary: s.summary,
    overview: s.overview,
    location: s.location,
    location_images: s.locationImages,
    site_plan_image: s.sitePlans[0]?.image ?? '', // legacy column mirrors the first image
    site_plans: s.sitePlans.map(({ id, image, title }) => ({ id, image, title })),
    price: s.price,
    price_public: s.pricePublic,
    benefits: s.benefits,
    shorts: s.shorts,
    published: s.published,
    sort_order: s.sortOrder,
  };
}

function typeToRow(t: SiteType): Row {
  return {
    id: t.id,
    site_id: t.siteId,
    label: t.label,
    active: t.active,
    sort_order: t.sortOrder,
    area: t.area,
    plan_image: t.planImage,
    description: t.description,
    price: t.price,
  };
}

function requestFromRow(r: Row): CustomerRequest {
  return {
    id: r.id,
    siteId: r.site_id,
    typeId: r.type_id,
    kind: r.request_kind,
    source: r.source ?? 'web',
    deletedAt: r.deleted_at ?? null,
    viewedAt: r.viewed_at,
    canSoftDelete: 'deleted_at' in r, // column exists only after migration 20261202
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    preferredAt: r.preferred_at,
    note: r.note ?? '',
    status: r.status,
    createdAt: r.created_at,
  };
}

function fail(error: { message: string; code?: string } | null, what: string): asserts error is null {
  if (error) {
    console.error(what, error);
    throw new BackendError(`${what}에 실패했어요. 잠시 뒤 다시 시도해 주세요.`, { cause: error });
  }
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

  async function hasRequests(column: 'site_id' | 'type_id', id: string) {
    const { data, error } = await sb.from('njs_requests').select('id').eq(column, id).limit(1);
    fail(error, '접수 이력 확인');
    return (data ?? []).length > 0;
  }

  return {
    mode: 'supabase',

    // Public reads use the price-masking views (njs_public_sites / njs_public_site_types). Visitors have no
    // SELECT on the base tables, so prices of price_public = false sites never leave the database.
    async listPublicSites() {
      const [sites, types] = await Promise.all([
        sb.from('njs_public_sites').select('*').order('sort_order').order('created_at', { ascending: false }),
        sb.from('njs_public_site_types').select('*').order('sort_order'),
      ]);
      fail(sites.error, '현장 목록 불러오기');
      fail(types.error, '평형 정보 불러오기');
      return (sites.data ?? []).map((r) => siteFromRow({ ...r, njs_site_types: (types.data ?? []).filter((t) => t.site_id === r.id) }));
    },

    async getPublicSite(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const [site, types] = await Promise.all([
        sb.from('njs_public_sites').select('*').eq('id', id).maybeSingle(),
        sb.from('njs_public_site_types').select('*').eq('site_id', id).order('sort_order'),
      ]);
      fail(site.error, '현장 정보 불러오기');
      fail(types.error, '평형 정보 불러오기');
      return site.data ? siteFromRow({ ...site.data, njs_site_types: types.data ?? [] }) : null;
    },

    async submitRequest(req) {
      // No .select(): anon has no SELECT on njs_requests, so we must not ask for RETURNING.
      const { error } = await sb.from('njs_requests').insert({
        site_id: req.siteId,
        type_id: req.typeId,
        request_kind: req.kind,
        customer_name: req.customerName,
        customer_phone: req.customerPhone,
        preferred_at: req.preferredAt,
        note: req.note,
        contact_consent: req.contactConsent,
      });
      fail(error, '접수');
    },

    async getSession() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const { data: isAdmin, error } = await sb.rpc('njs_is_admin');
      if (error) console.error('njs_is_admin', error);
      return { email: user.email ?? '', isAdmin: isAdmin === true };
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') setTimeout(cb, 0);
      });
      return () => data.subscription.unsubscribe();
    },

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new BackendError(error.message === 'Invalid login credentials' ? '아이디 또는 비밀번호가 맞지 않아요.' : '로그인에 실패했어요. 잠시 뒤 다시 시도해 주세요.');
    },

    async signOut() {
      await sb.auth.signOut();
    },

    async adminListSites() {
      const { data, error } = await sb.from('njs_sites').select('*, njs_site_types(*)').order('sort_order').order('created_at', { ascending: false });
      fail(error, '현장 목록 불러오기');
      return (data ?? []).map(siteFromRow);
    },

    async adminGetSite(id) {
      const { data, error } = await sb.from('njs_sites').select('*, njs_site_types(*)').eq('id', id).maybeSingle();
      fail(error, '현장 불러오기');
      return data ? siteFromRow(data) : null;
    },

    async adminSaveSite(site, removedTypeIds) {
      let sitePlansSaved = true;
      let { error } = await sb.from('njs_sites').upsert(siteToRow(site), { onConflict: 'id' });
      if (error && /site_plans/.test(error.message)) {
        // DB without the site_plans column (20261206 not applied): save the first image in the legacy column only.
        const legacyRow = siteToRow(site);
        delete legacyRow.site_plans;
        ({ error } = await sb.from('njs_sites').upsert(legacyRow, { onConflict: 'id' }));
        sitePlansSaved = false;
      }
      fail(error, '현장 저장');
      if (site.types.length) {
        const { error: typeError } = await sb.from('njs_site_types').upsert(site.types.map(typeToRow), { onConflict: 'id' });
        fail(typeError, '평형 타입 저장');
      }
      const deactivatedTypes: string[] = [];
      for (const typeId of removedTypeIds) {
        if (await hasRequests('type_id', typeId)) {
          const { error: e } = await sb.from('njs_site_types').update({ active: false }).eq('id', typeId);
          fail(e, '평형 타입 비활성화');
          deactivatedTypes.push(typeId);
        } else {
          const { error: e } = await sb.from('njs_site_types').delete().eq('id', typeId);
          fail(e, '평형 타입 삭제');
        }
      }
      return { deactivatedTypes, sitePlansSaved };
    },

    async adminSetPublished(id, published) {
      const { error } = await sb.from('njs_sites').update({ published }).eq('id', id);
      fail(error, '공개 상태 변경');
    },

    async adminDeleteSite(id) {
      if (await hasRequests('site_id', id)) return 'hasHistory';
      const { error: typeError } = await sb.from('njs_site_types').delete().eq('site_id', id);
      fail(typeError, '평형 타입 삭제');
      const { error } = await sb.from('njs_sites').delete().eq('id', id);
      fail(error, '현장 삭제');
      return 'deleted';
    },

    async adminReorder(ids) {
      const results = await Promise.all(ids.map((id, i) => sb.from('njs_sites').update({ sort_order: i + 1 }).eq('id', id)));
      fail(results.find((r) => r.error)?.error ?? null, '노출 순서 저장');
    },

    async adminListRequests() {
      const { data, error } = await sb.from('njs_requests').select('*').order('created_at', { ascending: false }).limit(500);
      fail(error, '접수 목록 불러오기');
      // Soft-deleted rows stay in the table (restorable) but never show in the inbox or the new count.
      return (data ?? []).map(requestFromRow).filter((r) => !r.deletedAt);
    },

    async adminGetRequest(id) {
      const { data, error } = await sb.from('njs_requests').select('*').eq('id', id).maybeSingle();
      fail(error, '접수 불러오기');
      const req = data ? requestFromRow(data) : null;
      return req && !req.deletedAt ? req : null;
    },

    async adminMarkRequestViewed(id) {
      const { data, error } = await sb.from('njs_requests')
        .update({ viewed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('status', 'new')
        .is('deleted_at', null)
        .is('viewed_at', null)
        .select('viewed_at')
        .maybeSingle();
      fail(error, '접수 확인 저장');
      return data?.viewed_at ?? (await this.adminGetRequest(id))?.viewedAt ?? null;
    },

    async adminUpdateRequestStatus(id, status) {
      const { data, error } = await sb.from('njs_requests').update({ status }).eq('id', id).select('id');
      fail(error, '상태 변경');
      if (!data?.length) throw new BackendError('상태를 바꾸지 못했어요. 관리자 권한을 확인해 주세요.');
    },

    async adminDeleteRequest(id) {
      // deleted_by is filled by a trigger (auth.uid()). RLS: only njs_is_admin() may update.
      // .select() makes PostgREST return the changed rows. Without it, an update that RLS filtered out
      // (not an admin, or already deleted) still answers 204 and would look like a success.
      const { data, error } = await sb
        .from('njs_requests')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .is('deleted_at', null)
        .select('id');
      if (error && /deleted_at/.test(error.message)) throw new BackendError('삭제 기능에 필요한 DB 변경(20261202 마이그레이션)이 아직 적용되지 않았어요.', { cause: error });
      fail(error, '접수 삭제');
      if (!data?.length) throw new BackendError('접수를 삭제하지 못했어요. 관리자 권한이 없거나 이미 삭제된 접수예요.');
    },

    async adminSavePushSubscription(sub) {
      const { error } = await sb.from('njs_push_subscriptions').upsert(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth, device_label: sub.deviceLabel, enabled: true },
        { onConflict: 'endpoint' },
      );
      if (error && /njs_push_subscriptions/.test(error.message)) throw new BackendError('알림 기능에 필요한 DB 변경(20261202 마이그레이션)이 아직 적용되지 않았어요.', { cause: error });
      fail(error, '알림 설정 저장');
    },

    async adminDeletePushSubscription(endpoint) {
      const { error } = await sb.from('njs_push_subscriptions').delete().eq('endpoint', endpoint);
      fail(error, '알림 끄기');
    },

    async adminCreateRequest(req) {
      // Needs migration 20261201_njs_manual_requests.sql (source column + admin INSERT policy).
      const { data, error } = await sb
        .from('njs_requests')
        .insert({
          site_id: req.siteId,
          type_id: req.typeId,
          request_kind: req.kind,
          source: req.source,
          status: req.status,
          customer_name: req.customerName,
          customer_phone: req.customerPhone,
          preferred_at: req.preferredAt,
          note: req.note,
          contact_consent: req.contactConsent,
        })
        .select('id')
        .single();
      if (error && /source/.test(error.message)) throw new BackendError('직접 추가 기능에 필요한 DB 변경(20261201 마이그레이션)이 아직 적용되지 않았어요.', { cause: error });
      fail(error, '접수 추가');
      return data!.id as string;
    },

    async adminGetNotification(requestId) {
      // njs_notifications comes from supabase/migrations/20261130_njs_details_notifications.sql.
      const { data, error } = await sb.from('njs_notifications').select('status, attempts, last_error, sent_at').eq('request_id', requestId).maybeSingle();
      if (error || !data) return null;
      return { status: data.status, attempts: data.attempts, lastError: data.last_error ?? '', sentAt: data.sent_at } as RequestNotification;
    },

    async uploadImage(siteId, file) {
      const path = `sites/${siteId}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'image/jpeg', cacheControl: '31536000', upsert: false });
      fail(error, '이미지 업로드');
      return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    },
  };
}
