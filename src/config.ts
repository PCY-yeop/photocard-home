// Public contact channels. Only confirmed addresses are hard-coded; unconfirmed ones come from env
// and stay disabled on screen until they are set (never link example values in production).
const env = import.meta.env;

export const config = {
  brandName: '내집쇼츠',
  phone: '1800-6988', // 대표번호 (홈 '전화 상담')
  youtubeShortsUrl: 'https://www.youtube.com/@%EB%82%B4%EC%A7%91%EC%87%BC%EC%B8%A0/shorts',
  instagramUrl: 'https://www.instagram.com/myhome_shorts/',
  blogHomeUrl: (env.VITE_NJS_BLOG_HOME_URL ?? '').trim(), // 내집쇼츠 블로그 홈 (미확인 → 비활성)
  smsNumber: (env.VITE_NJS_SMS_NUMBER ?? '').trim(), // 업무용 문자 수신번호 (미확인 → 비활성)
};

export function telHref(phone: string) {
  return `tel:${phone.replace(/[^0-9+]/g, '')}`;
}

export function smsHref(phone: string) {
  return phone ? `sms:${phone.replace(/[^0-9+]/g, '')}` : '';
}
