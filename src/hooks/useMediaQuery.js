import { useEffect, useState } from 'react';

const matches = query => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false);

export function useMediaQuery(query) {
  const [value, setValue] = useState(() => matches(query));

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setValue(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, [query]);

  return value;
}
