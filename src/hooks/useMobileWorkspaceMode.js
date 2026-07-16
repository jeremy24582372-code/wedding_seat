import { useEffect, useState } from 'react';

export function useMobileWorkspaceMode({ onExitMobile } = {}) {
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined'
      ? window.matchMedia('(width <= 760px)').matches
      : false
  ));

  useEffect(() => {
    const mediaQuery = window.matchMedia('(width <= 760px)');
    const handleChange = event => {
      setIsMobile(event.matches);
      if (!event.matches) onExitMobile?.();
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [onExitMobile]);

  return isMobile;
}
