import { useEffect, useState } from 'react';

export function useMobileWorkspaceMode({ onExitMobile } = {}) {
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined'
      ? window.matchMedia('(width <= 760px)').matches
      : false
  ));

  useEffect(() => {
    const mediaQuery = window.matchMedia('(width <= 760px)');
    let previousMatches = mediaQuery.matches;
    const handleChange = event => {
      if (previousMatches === event.matches) return;
      previousMatches = event.matches;
      setIsMobile(event.matches);
      if (!event.matches) onExitMobile?.();
    };
    const handleResize = () => handleChange({ matches: mediaQuery.matches });

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
    } else {
      mediaQuery.addListener(handleChange);
    }
    window.addEventListener('resize', handleResize);

    return () => {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleChange);
      } else {
        mediaQuery.removeListener(handleChange);
      }
      window.removeEventListener('resize', handleResize);
    };
  }, [onExitMobile]);

  return isMobile;
}
