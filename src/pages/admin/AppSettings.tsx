import { useEffect, useState } from 'react';
import { toast } from '../../components/Feedback';
import { Icon } from '../../components/Icon';
import { canPromptInstall, disablePush, enablePush, getPushState, isIos, isStandalone, onInstallChange, promptInstall, type PushState } from '../../lib/pwa';
import { useBackToClose } from '../../lib/useBackToClose';

const PUSH_TEXT: Record<PushState, string> = {
  on: '이 기기에서 새 방문예약 알림을 받고 있어요.',
  off: '이 기기는 알림을 받지 않아요.',
  denied: '이 브라우저에서 알림이 차단돼 있어요. 브라우저(또는 휴대폰) 설정에서 내집쇼츠 알림을 허용한 뒤 다시 눌러 주세요.',
  'not-configured': '알림 서버 설정(VAPID 키, 알림 함수 배포)이 끝나지 않아 아직 켤 수 없어요. 접수함 자동 갱신은 계속 동작해요.',
  unsupported: '이 브라우저는 웹 푸시 알림을 지원하지 않아요.',
  'needs-install': 'iPhone·iPad는 홈 화면에 설치한 앱에서만 알림을 받을 수 있어요. 먼저 아래 방법으로 설치한 뒤, 설치한 앱에서 알림 받기를 눌러 주세요.',
};

/** Admin-only sheet: install the Studio as a home-screen app, and turn push alerts on/off for this device. */
export function AppSettings({ onClose: closeNow }: { onClose: () => void }) {
  const onClose = useBackToClose(closeNow);
  const [installable, setInstallable] = useState(canPromptInstall());
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const standalone = isStandalone();

  useEffect(() => onInstallChange(() => setInstallable(canPromptInstall())), []);
  useEffect(() => {
    getPushState().then(setPush, () => setPush('unsupported'));
  }, []);

  async function togglePush() {
    if (busy || !push) return;
    setBusy(true);
    try {
      const next = push === 'on' ? await disablePush() : await enablePush();
      setPush(next);
      if (next === 'on') toast('이 기기에서 알림을 받아요');
      else if (push === 'on') toast('이 기기 알림을 껐어요');
    } catch (e) {
      toast(e instanceof Error ? e.message : '알림 설정을 바꾸지 못했어요.');
      setPush(await getPushState().catch(() => 'unsupported' as PushState));
    } finally {
      setBusy(false);
    }
  }

  const canToggle = push === 'on' || push === 'off' || push === 'denied';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="앱 설치 · 알림" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>앱 설치 · 알림</h2>
          <button className="icon-btn" aria-label="닫기" onClick={onClose}>
            <Icon name="x" size={22} />
          </button>
        </div>

        <section className="sheet-section">
          <h3>
            <Icon name="download" size={18} /> 휴대폰 홈 화면에 설치
          </h3>
          {standalone ? (
            <p className="muted small">지금 설치한 내집쇼츠 Studio 앱으로 열려 있어요.</p>
          ) : installable ? (
            <>
              <p className="muted small">설치하면 홈 화면 아이콘으로 바로 관리자 화면(/admin)이 열려요.</p>
              <button className="btn btn-navy btn-block" onClick={() => promptInstall()}>
                홈 화면에 설치
              </button>
            </>
          ) : isIos() ? (
            <ol className="sheet-steps">
              <li>Safari에서 이 화면을 열어요.</li>
              <li>아래쪽 공유 버튼(네모에 위쪽 화살표)을 눌러요.</li>
              <li>'홈 화면에 추가'를 눌러요.</li>
            </ol>
          ) : (
            <ol className="sheet-steps">
              <li>Chrome에서 이 화면을 열어요.</li>
              <li>오른쪽 위 메뉴(⋮)를 눌러요.</li>
              <li>'앱 설치' 또는 '홈 화면에 추가'를 눌러요.</li>
            </ol>
          )}
        </section>

        <section className="sheet-section">
          <h3>
            <Icon name="bell" size={18} /> 새 방문예약 알림
          </h3>
          <p className="muted small">{push ? PUSH_TEXT[push] : '확인 중…'}</p>
          {canToggle && (
            <button className={`btn btn-block ${push === 'on' ? 'btn-outline' : 'btn-navy'}`} onClick={togglePush} disabled={busy}>
              {busy ? '처리 중…' : push === 'on' ? '이 기기 알림 끄기' : '알림 받기'}
            </button>
          )}
          <p className="field-hint">알림에는 고객 이름·연락처·문의 내용이 들어가지 않아요. 누르면 예약·문의 접수함이 열려요. 기기마다 따로 켜고 끌 수 있어요.</p>
        </section>
      </div>
    </div>
  );
}
