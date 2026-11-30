import { useEffect } from 'react';
import type { ShortVideo } from '../types';
import { Icon } from './Icon';

/** Extracts a YouTube video id from shorts/watch/youtu.be URLs. */
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:shorts\/|watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : null;
}

export function ShortThumb({ short, onOpen, size = 'sm', fallback }: { short: ShortVideo; onOpen: () => void; size?: 'sm' | 'lg'; fallback?: string }) {
  const thumb = short.thumbnail || fallback;
  return (
    <button className={`short-thumb short-${size}`} onClick={onOpen} aria-label={`쇼츠 재생: ${short.title}`}>
      {thumb ? <img src={thumb} alt="" loading="lazy" /> : <div className="img-placeholder" />}
      <span className="play">
        <Icon name="play" size={size === 'lg' ? 28 : 14} filled />
      </span>
      {size === 'lg' && <span className="short-title">{short.title}</span>}
    </button>
  );
}

export function ShortsModal({ short, onClose }: { short: ShortVideo; onClose: () => void }) {
  const id = youtubeId(short.url);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={short.title} onClick={onClose}>
      <div className="shorts-modal" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn modal-close" aria-label="닫기" onClick={onClose}>
          <Icon name="x" size={24} />
        </button>
        <div className="shorts-frame">
          {id ? (
            <iframe
              src={`https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1`}
              title={short.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className="shorts-unsupported">YouTube 링크가 아니어서 미리보기를 표시할 수 없습니다.</div>
          )}
        </div>
        <p className="shorts-caption">{short.title}</p>
        <a className="btn btn-outline btn-sm" href={short.url} target="_blank" rel="noreferrer">
          <Icon name="external" size={16} /> 원본에서 보기
        </a>
      </div>
    </div>
  );
}
