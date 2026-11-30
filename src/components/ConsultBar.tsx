import { useSettings } from '../data/useData';
import { Icon } from './Icon';

/** Fixed bottom CTA on public pages: phone + KakaoTalk only. */
export function ConsultBar({ phone }: { phone?: string }) {
  const settings = useSettings();
  const tel = (phone || settings.defaultPhone).replace(/[^0-9+]/g, '');
  return (
    <div className="consult-bar">
      <a className="btn btn-outline" href={`tel:${tel}`}>
        <Icon name="phone" size={18} />
        전화 상담
      </a>
      <a className="btn btn-primary" href={settings.kakaoChannelUrl} target="_blank" rel="noreferrer">
        <Icon name="chat" size={18} />
        카카오톡 상담
      </a>
    </div>
  );
}
