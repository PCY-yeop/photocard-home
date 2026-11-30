import { useEffect, useRef } from 'react';

/**
 * Gives an overlay (image viewer, video player) its own history entry while it is open, so the phone's
 * back button closes the overlay instead of leaving the page. Closing it another way (X button, Esc)
 * removes that entry again with history.back(), so the history does not pile up.
 *
 * Returns a `close` function the overlay's own close buttons should call.
 */
export function useBackToClose(onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closedByBack = useRef(false);

  useEffect(() => {
    // Same URL, extra entry. Keep inApp so the page's own back button still knows there is in-app history.
    // (Skip if the entry already exists: React dev StrictMode mounts effects twice.)
    if (!history.state?.overlay) history.pushState({ ...(history.state ?? {}), overlay: true }, '');
    const onPop = () => {
      closedByBack.current = true;
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  return () => {
    if (closedByBack.current) return;
    // Pop our own entry; the popstate listener then calls onClose.
    if (history.state?.overlay) history.back();
    else onCloseRef.current();
  };
}
