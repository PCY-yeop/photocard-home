// Data access boundary. UI code only talks to `Backend`.
// - supabaseBackend: production (env VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY)
// - demoBackend: local development without keys (localStorage, sample data, fake login)
import type { AdminNewRequest, CustomerRequest, NewRequest, RequestNotification, RequestStatus, Site } from '../types';

export interface AdminSession {
  email: string;
  isAdmin: boolean;
}

export type BackendMode = 'supabase' | 'demo' | 'unconfigured';

export interface Backend {
  mode: BackendMode;

  // Public (no login)
  listPublicSites(): Promise<Site[]>; // published only, active types only, sorted by sortOrder
  getPublicSite(id: string): Promise<Site | null>;
  submitRequest(req: NewRequest): Promise<void>; // INSERT only — no SELECT/RETURNING

  // Auth
  getSession(): Promise<AdminSession | null>;
  onAuthChange(cb: () => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;

  // Admin (RLS: njs_is_admin())
  adminListSites(): Promise<Site[]>;
  adminGetSite(id: string): Promise<Site | null>;
  /** Upserts the site and its types. Types in `removedTypeIds` are deleted, or deactivated when they have requests. */
  adminSaveSite(site: Site, removedTypeIds: string[]): Promise<{ deactivatedTypes: string[]; sitePlansSaved?: boolean }>; // sitePlansSaved=false: only the first 단지배치도 image was stored (20261206 not applied)
  adminSetPublished(id: string, published: boolean): Promise<void>;
  /** Deletes a site with no request history. Returns 'hasHistory' (and changes nothing) otherwise. */
  adminDeleteSite(id: string): Promise<'deleted' | 'hasHistory'>;
  adminReorder(idsInOrder: string[]): Promise<void>;
  adminListRequests(): Promise<CustomerRequest[]>; // newest first
  adminGetRequest(id: string): Promise<CustomerRequest | null>;
  adminMarkRequestViewed(id: string): Promise<string | null>;
  adminUpdateRequestStatus(id: string, status: RequestStatus): Promise<void>;
  /** Adds a phone/SMS request typed in by the operator. Returns the new request id. (UI removed; needs 20261201, not applied.) */
  adminCreateRequest(req: AdminNewRequest): Promise<string>;
  /** Soft-deletes a request (sets deleted_at). Restorable by clearing deleted_at. Needs 20261202. */
  adminDeleteRequest(id: string): Promise<void>;
  /** Stores / removes this device's Web Push subscription for the signed-in admin. Needs 20261202. */
  adminSavePushSubscription(sub: { endpoint: string; p256dh: string; auth: string; deviceLabel: string }): Promise<void>;
  adminDeletePushSubscription(endpoint: string): Promise<void>;
  adminGetNotification(requestId: string): Promise<RequestNotification | null>;
  uploadImage(siteId: string, file: Blob): Promise<string>; // returns public URL
}

export class BackendError extends Error {}

export function newUuid() {
  return crypto.randomUUID();
}
