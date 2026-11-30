import { config, smsHref, telHref } from '../config';
import { BlogMark, Icon, InstagramMark, ShortsMark, SmsMark } from './Icon';

/** 쇼츠 · 인스타 · 블로그 · 문자 strip under the home banner. Unconfirmed channels render disabled. */
export function ChannelStrip() {
  const items = [
    { label: '쇼츠', href: config.youtubeShortsUrl, icon: <ShortsMark />, external: true },
    { label: '인스타', href: config.instagramUrl, icon: <InstagramMark />, external: true },
    { label: '블로그', href: config.blogHomeUrl, icon: <BlogMark />, external: true },
    { label: '문자', href: smsHref(config.smsNumber), icon: <SmsMark />, external: false },
  ];
  return (
    <nav className="channel-strip" aria-label="내집쇼츠 채널">
      {items.map((it) =>
        it.href ? (
          <a key={it.label} href={it.href} {...(it.external ? { target: '_blank', rel: 'noreferrer' } : {})}>
            {it.icon}
            <span>{it.label}</span>
          </a>
        ) : (
          <span key={it.label} className="disabled" aria-disabled="true" title="준비 중">
            {it.icon}
            <span>{it.label}</span>
          </span>
        ),
      )}
    </nav>
  );
}

/** Fixed bottom bar on home: 전화 상담 (대표번호) + 문자 문의 (업무용 문자번호). */
export function HomeContactBar() {
  const sms = smsHref(config.smsNumber);
  return (
    <div className="bottom-bar">
      <a className="btn btn-navy" href={telHref(config.phone)}>
        <Icon name="phone" size={18} />
        전화 상담
      </a>
      {sms ? (
        <a className="btn btn-outline" href={sms}>
          <Icon name="message" size={18} />
          문자 문의
        </a>
      ) : (
        <button className="btn btn-outline" disabled title="문자 수신번호 확인 후 열려요">
          <Icon name="message" size={18} />
          문자 문의
        </button>
      )}
    </div>
  );
}
