import { config, smsHref, telHref } from '../config';
import { Icon } from './Icon';

/** Thin white top bar used on every public page. The small lock icon on the right opens /admin
 *  (requested by the operator; the Studio itself still needs a login + admin rights).
 *  On PC (no fixed bottom bar) it also carries the 전화 상담 / 문자 문의 actions. */
export function TopBar({ back }: { back?: () => void }) {
  const sms = smsHref(config.smsNumber);
  return (
    <header className="top-bar">
      {back && (
        <button className="icon-btn back-btn" aria-label="뒤로가기" onClick={back}>
          <Icon name="chevronLeft" size={24} />
        </button>
      )}
      <a href="/" className="brand-text">
        내집쇼츠
      </a>
      <nav className="top-actions" aria-label="상담">
        <a className="top-action" href={telHref(config.phone)}>
          <Icon name="phone" size={16} /> 전화 상담 {config.phone}
        </a>
        {sms && (
          <a className="top-action" href={sms}>
            <Icon name="message" size={16} /> 문자 문의
          </a>
        )}
      </nav>
      <a href="/admin" className="icon-btn top-studio" aria-label="관리자 Studio" title="관리자 Studio">
        <Icon name="lock" size={20} />
      </a>
    </header>
  );
}
