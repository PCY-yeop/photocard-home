import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { backend } from '../../data';
import { DEMO_ACCOUNTS } from '../../data/demoBackend';
import { useAsync, useAuth } from '../../data/useData';
import { useAutoRefresh } from '../../lib/useAutoRefresh';
import { navigate } from '../../router';
import { isNewRequest } from '../../types';
import { AppSettings } from './AppSettings';

/** Signs out of Supabase first, then goes to the customer home. Going back to /admin shows only the login screen. */
async function signOutToHome() {
  try {
    await backend.signOut();
  } finally {
    navigate('/', { replace: true });
  }
}

/** Guards every /admin page: needs a login session AND njs_is_admin(). Data is protected again by RLS. */
export function AdminGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.status === 'loading') return <p className="empty">확인 중…</p>;
  if (auth.status === 'signedOut') return <Login />;
  if (!auth.session.isAdmin) {
    return (
      <div className="page admin">
        <HomeLink />
        <div className="login-box">
          <h1>접근 권한이 없어요</h1>
          <p className="muted">{auth.session.email} 계정에는 내집쇼츠 관리자 권한이 없어요. 운영자에게 권한을 요청해 주세요.</p>
          <button className="btn btn-outline btn-block" onClick={signOutToHome}>
            로그아웃
          </button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

/** Top-left '← 메인 홈' on the login screens: a plain link to '/' (does not depend on browser history). */
function HomeLink() {
  return (
    <div className="login-top">
      <a href="/" className="back-home">
        <Icon name="chevronLeft" size={18} /> 메인 홈
      </a>
    </div>
  );
}

function Login() {
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const identifier = loginId.trim();
    if (!identifier || !password) return setError('아이디와 비밀번호를 입력해 주세요.');
    if (!identifier.includes('@') && !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(identifier)) {
      return setError('아이디는 영문, 숫자, 하이픈, 밑줄로 입력해 주세요.');
    }
    const email = identifier.includes('@') ? identifier : identifier.toLowerCase() + '@xn--220bt14a30fdse.kr';
    setBusy(true);
    setError('');
    try {
      await backend.signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page admin">
      <HomeLink />
      <form className="login-box" onSubmit={submit} noValidate>
        <p className="brand-text">
          내집쇼츠 <em>Studio</em>
        </p>
        <h1>관리자 로그인</h1>
        {backend.mode === 'unconfigured' && <p className="form-error">Supabase 연결 설정(VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY)이 없어 로그인할 수 없어요.</p>}
        {backend.mode === 'demo' && (
          <p className="demo-note">
            데모 모드예요. 아이디 <code>admin</code>(관리자) 또는 <code>user</code>(권한 없음), 비밀번호 <code>{DEMO_ACCOUNTS.password}</code>
          </p>
        )}
        <label className="field">
          <span className="field-label">아이디 또는 이메일</span>
          <input type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={loginId} onChange={(e) => setLoginId(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">비밀번호</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-navy btn-block" disabled={busy}>
          {busy ? '확인 중…' : '로그인'}
        </button>
      </form>
    </div>
  );
}

export function AdminHeader({ active, viewedAt }: { active: 'sites' | 'requests'; viewedAt?: string | null }) {
  const { data: requests, reload } = useAsync(() => backend.adminListRequests(), [active, viewedAt]);
  useAutoRefresh(reload); // new customer requests show up in the badge without reloading the page
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const newCount = requests?.filter(isNewRequest).length ?? 0;
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuOpen]);
  useEffect(() => {
    // Visible in the browser tab title even when the Studio tab is in the background.
    document.title = newCount ? `(${newCount}) 내집쇼츠 Studio` : '내집쇼츠 Studio';
  }, [newCount]);
  return (
    <header className="admin-header">
      <div className="admin-header-top">
        <a href="/admin" className="brand-text">
          내집쇼츠 <em>Studio</em>
        </a>
        <div className="admin-header-actions">
          {/* Goes to the customer home but keeps the admin session and this device's alert setting. */}
          <a href="/" className="btn btn-sm home-btn">
            <Icon name="home" size={16} /> 메인 홈
          </a>
          <div className="menu-wrap">
            <button
              className="icon-btn"
              aria-label="관리자 메뉴"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
            >
              <Icon name="more" size={22} />
            </button>
            {menuOpen && (
              <div className="menu" role="menu">
                <button role="menuitem" onClick={() => setSettingsOpen(true)}>
                  <Icon name="bell" size={16} /> 앱 설치 · 알림
                </button>
                <button role="menuitem" className="danger" onClick={signOutToHome}>
                  <Icon name="logout" size={16} /> 로그아웃
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {settingsOpen && <AppSettings onClose={() => setSettingsOpen(false)} />}
      <nav className="admin-tabs">
        <a href="/admin" className={active === 'sites' ? 'on' : ''}>
          현장 관리
        </a>
        <a href="/admin/requests" className={active === 'requests' ? 'on' : ''}>
          예약·문의 접수함
          {newCount > 0 && <span className="count">{newCount}</span>}
        </a>
      </nav>
      {backend.mode === 'demo' && <p className="demo-bar">데모 모드 · 이 브라우저에만 저장되는 예시 데이터</p>}
    </header>
  );
}
