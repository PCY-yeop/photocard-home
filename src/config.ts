// Public contact channels. Values confirmed by the operator are the defaults; env vars can still
// override them per deployment (VITE_NJS_BLOG_HOME_URL, VITE_NJS_SMS_NUMBER).
const env = import.meta.env;

export const config = {
  brandName: '내집쇼츠',
  phone: '1800-6988', // 대표번호 (홈 '전화 상담')
  youtubeShortsUrl: 'https://www.youtube.com/@%EB%82%B4%EC%A7%91%EC%87%BC%EC%B8%A0/shorts', // 내집쇼츠 채널
  instagramUrl: 'https://www.instagram.com/myhome_shorts/',
  blogHomeUrl: (env.VITE_NJS_BLOG_HOME_URL ?? '').trim() || 'https://blog.naver.com/myshorts', // 내집쇼츠 블로그 홈 (2026-11-30 확정)
  smsNumber: (env.VITE_NJS_SMS_NUMBER ?? '').trim() || '010-2284-4859', // 문자 문의 수신번호 (2026-11-30 확정)
  /** Web Push public key (VAPID, public by design). The private key lives only in Supabase Edge Function secrets.
   *  VITE_NJS_VAPID_PUBLIC_KEY can override it; it must match the function's NJS_VAPID_PUBLIC_KEY. */
  vapidPublicKey:
    (env.VITE_NJS_VAPID_PUBLIC_KEY ?? '').trim() || 'BKGC7EexFBraW1HopfzHEb_MFxxxtJS2HmvlklU9RrcI_ltSzj07mxv4aO0zuQUF93S2uL0llbmE-O1WMLMtRJ8',
};

export function telHref(phone: string) {
  return `tel:${phone.replace(/[^0-9+]/g, '')}`;
}

/** sms: link with the recipient filled in. Opens the phone's message composer; nothing is sent automatically. */
export function smsHref(phone: string) {
  const digits = phone.replace(/[^0-9+]/g, '');
  return digits ? `sms:${digits}` : '';
}
