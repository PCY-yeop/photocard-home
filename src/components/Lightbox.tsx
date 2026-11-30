import { useEffect, useState } from 'react';
import { useBackToClose } from '../lib/useBackToClose';
import { Icon } from './Icon';

/** Tappable image that opens full screen. Tap again to toggle 2x zoom; pinch zoom also works. */
export function ZoomableImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={`zoomable ${className ?? ''}`} onClick={() => setOpen(true)} aria-label={`${alt} 크게 보기`}>
        <img src={src} alt={alt} loading="lazy" />
        <span className="zoom-hint">
          <Icon name="zoom" size={16} /> 확대
        </span>
      </button>
      {open && <Lightbox src={src} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}

function Lightbox({ src, alt, onClose: closeNow }: { src: string; alt: string; onClose: () => void }) {
  const [zoomed, setZoomed] = useState(false);
  const onClose = useBackToClose(closeNow); // phone back button closes the viewer, not the page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={alt}>
      <button className="icon-btn lightbox-close" aria-label="닫기" onClick={onClose}>
        <Icon name="x" size={26} />
      </button>
      <div className={`lightbox-scroll ${zoomed ? 'zoomed' : ''}`} onClick={() => setZoomed((z) => !z)}>
        <img src={src} alt={alt} />
      </div>
      <p className="lightbox-hint">{zoomed ? '한 번 더 누르면 원래 크기로 돌아가요' : '누르면 2배로 확대돼요'}</p>
    </div>
  );
}
