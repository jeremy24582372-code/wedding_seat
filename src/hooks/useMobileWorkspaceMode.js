import { useEffect, useState } from 'react';

export function useMobileWorkspaceMode() {
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined'
      ? window.matchMedia('(width <= 760px)').matches
      : false
  ));

  useEffect(() => {
    const mediaQuery = window.matchMedia('(width <= 760px)');
    const handleChange = event => setIsMobile(event.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return isMobile;
}
