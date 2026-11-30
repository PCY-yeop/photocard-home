import { useState } from 'react';
import { useSettings } from '../data/useData';
import { Icon, InstagramMark, LogoMark, YoutubeMark } from './Icon';

export function PublicHeader({ showSns = true }: { showSns?: boolean }) {
  const settings = useSettings();
  const [open, setOpen] = useState(false);
  return (
    <header className="app-header">
      <a href="#/" className="logo" aria-label="내집쇼츠 홈">
        <LogoMark />
        <span>{settings.brandName}</span>
      </a>
      {showSns && (
        <nav className="sns" aria-label="SNS">
          <a href={settings.youtubeUrl} target="_blank" rel="noreferrer">
            <YoutubeMark />
            유튜브
          </a>
          <a href={settings.instagramUrl} target="_blank" rel="noreferrer">
            <InstagramMark />
            인스타그램
          </a>
        </nav>
      )}
      <button className="icon-btn" aria-label="메뉴" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name={open ? 'x' : 'menu'} size={24} />
      </button>
      {open && (
        <div className="drawer" onClick={() => setOpen(false)}>
          <a href="#/">홈</a>
          <a href="#/sites">전체 분양 현장</a>
          <a href={settings.youtubeUrl} target="_blank" rel="noreferrer">유튜브 채널</a>
          <a href={settings.instagramUrl} target="_blank" rel="noreferrer">인스타그램</a>
          <a href="#/studio" className="drawer-studio">내집쇼츠 Studio (관리자)</a>
        </div>
      )}
    </header>
  );
}

export function StudioHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="app-header">
      <a href="#/studio" className="logo" aria-label="내집쇼츠 Studio">
        <LogoMark />
        <span>
          내집쇼츠 <em>Studio</em>
        </span>
      </a>
      <button className="icon-btn" aria-label="메뉴" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name={open ? 'x' : 'menu'} size={24} />
      </button>
      {open && (
        <div className="drawer" onClick={() => setOpen(false)}>
          <a href="#/studio">현장 관리</a>
          <a href="#/studio/new">현장 추가</a>
          <a href="#/">공개 홈페이지 보기</a>
        </div>
      )}
    </header>
  );
}
