import { useEffect, useState } from 'react';

/** PC layout breakpoint (matches `@media (min-width: 1024px)` in styles.css). */
export const DESKTOP_QUERY = '(min-width: 1024px)';

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
