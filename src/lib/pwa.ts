// Studio PWA helpers: install prompt, admin-only manifest/service worker, and per-device Web Push.
// Customer pages never load the manifest or the service worker.
import { config } from '../config';
import { backend } from '../data';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferredInstall: InstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // show our own button in the Studio instead of the browser mini-bar
  deferredInstall = e as InstallPromptEvent;
  installListeners.forEach((l) => l());
});
window.addEventListener('appinstalled', () => {
  deferredInstall = null;
  installListeners.forEach((l) => l());
});

export function onInstallChange(cb: () => void) {
  installListeners.add(cb);
  return () => {
    installListeners.delete(cb);
  };
}
export const canPromptInstall = () => Boolean(deferredInstall);
export async function promptInstall() {
  if (!deferredInstall) return false;
  await deferredInstall.prompt();
  const { outcome } = await deferredInstall.userChoice;
  deferredInstall = null;
  installListeners.forEach((l) => l());
  return outcome === 'accepted';
}
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const HEAD_TAGS: Array<[string, Record<string, string>]> = [
  ['link', { rel: 'manifest', href: '/studio.webmanifest' }],
  ['link', { rel: 'apple-touch-icon', href: '/icons/studio-apple-180.png' }],
  ['meta', { name: 'theme-color', content: '#0b1a3b' }],
  ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
  ['meta', { name: 'apple-mobile-web-app-title', content: '내집쇼츠 Studio' }],
];

/** Adds the Studio manifest/icons on admin pages and removes them on customer pages. */
export function setStudioHead(on: boolean) {
  document.querySelectorAll('[data-studio-pwa]').forEach((el) => el.remove());
  if (!on) return;
  for (const [tag, attrs] of HEAD_TAGS) {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    el.setAttribute('data-studio-pwa', '');
    document.head.appendChild(el);
  }
}

export async function registerStudioWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/studio-sw.js', { scope: '/admin' });
  } catch (e) {
    console.warn('Studio service worker registration failed', e);
    return null;
  }
}

// ---- Web Push (per device) ---------------------------------------------------------------

export type PushState = 'unsupported' | 'not-configured' | 'denied' | 'on' | 'off' | 'needs-install';

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function getPushState(): Promise<PushState> {
  if (isIos() && !isStandalone()) return 'needs-install'; // iOS only delivers web push to home-screen apps
  if (!pushSupported()) return 'unsupported';
  if (!config.vapidPublicKey) return 'not-configured';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/admin');
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

function base64UrlToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/i.test(ua) ? 'iPhone/iPad' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : '기기';
  return `${os} · ${isStandalone() ? '설치 앱' : '브라우저'}`;
}

/** Called only when the admin presses '알림 받기' — this is where the permission prompt appears. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported() || !config.vapidPublicKey) return getPushState();
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const reg = (await registerStudioWorker()) ?? (await navigator.serviceWorker.ready);
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(config.vapidPublicKey) }));
  const json = sub.toJSON();
  try {
    await backend.adminSavePushSubscription({ endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '', deviceLabel: deviceLabel() });
  } catch (e) {
    await sub.unsubscribe(); // keep browser and server in sync
    throw e;
  }
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration('/admin');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await backend.adminDeletePushSubscription(sub.endpoint).catch(() => undefined);
    await sub.unsubscribe();
  }
  return getPushState();
}
