import { useEffect } from 'react';
import { useBackToClose } from '../lib/useBackToClose';
import type { ShortVideo } from '../types';
import { Icon } from './Icon';

export interface YoutubeRef {
  id: string;
  /** true for youtube.com/shorts/… (vertical); regular videos are horizontal. */
  vertical: boolean;
}

/**
 * Parses YouTube Shorts and regular video links:
 * youtube.com/shorts/ID, youtube.com/watch?v=ID (v anywhere in the query), youtu.be/ID,
 * youtube.com/embed/ID, youtube.com/live/ID, m.youtube.com / music.youtube.com / youtube-nocookie.com.
 */
export function parseYoutube(raw: string): YoutubeRef | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const valid = (id: string | null | undefined) => (id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null);
  const parts = url.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be') {
    const id = valid(parts[0]);
    return id ? { id, vertical: false } : null;
  }
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  if (parts[0] === 'shorts') {
    const id = valid(parts[1]);
    return id ? { id, vertical: true } : null;
  }
  if (parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v') {
    const id = valid(parts[1]);
    return id ? { id, vertical: false } : null;
  }
  if (parts[0] === 'watch') {
    const id = valid(url.searchParams.get('v'));
    return id ? { id, vertical: false } : null;
  }
  return null;
}

/** Kept for existing callers: the video id of any supported YouTube link. */
export function youtubeId(url: string): string | null {
  return parseYoutube(url)?.id ?? null;
}

export function shortThumbnail(short: ShortVideo, fallback = '') {
  if (short.thumbnail) return short.thumbnail;
  const yt = parseYoutube(short.url);
  if (!yt) return fallback;
  // hqdefault is 4:3 (fine when cropped to 9:16); mqdefault is a clean 16:9 frame for regular videos.
  return `https://i.ytimg.com/vi/${yt.id}/${yt.vertical ? 'hqdefault' : 'mqdefault'}.jpg`;
}

export function isVerticalVideo(short: ShortVideo) {
  return parseYoutube(short.url)?.vertical ?? false;
}

/** Thumbnail card: 9:16 for Shorts, 16:9 for regular videos. Nothing plays until the visitor taps it. */
export function ShortThumb({ short, onOpen, fallback }: { short: ShortVideo; onOpen: () => void; fallback?: string }) {
  const thumb = shortThumbnail(short, fallback);
  const vertical = isVerticalVideo(short);
  return (
    <button className={`short-thumb ${vertical ? 'is-vertical' : 'is-horizontal'}`} onClick={onOpen} aria-label={`영상 재생: ${short.title}`}>
      {thumb ? <img src={thumb} alt="" loading="lazy" /> : <div className="img-placeholder" />}
      <span className="play">
        <Icon name="play" size={22} filled />
      </span>
      <span className="short-title">{short.title}</span>
    </button>
  );
}

export function ShortsModal({ short, onClose: closeNow }: { short: ShortVideo; onClose: () => void }) {
  const yt = parseYoutube(short.url);
  const onClose = useBackToClose(closeNow); // phone back button closes the player, not the page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={short.title} onClick={onClose}>
      <div className={`shorts-modal ${yt?.vertical === false ? 'is-horizontal' : 'is-vertical'}`} onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn modal-close" aria-label="닫기" onClick={onClose}>
          <Icon name="x" size={24} />
        </button>
        <div className="shorts-frame">
          {yt ? (
            <iframe
              src={`https://www.youtube.com/embed/${yt.id}?autoplay=1&playsinline=1&rel=0`}
              title={short.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className="shorts-unsupported">YouTube 링크가 아니어서 여기서 재생할 수 없어요.</div>
          )}
        </div>
        <p className="shorts-caption">{short.title}</p>
        <a className="btn btn-sm btn-ghost-light" href={short.url} target="_blank" rel="noreferrer">
          <Icon name="external" size={16} /> 유튜브에서 보기
        </a>
      </div>
    </div>
  );
}
