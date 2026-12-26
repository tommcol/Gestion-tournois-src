import { useEffect, useState } from 'react';

const query = '(prefers-color-scheme: dark)';

export function useSystemDark() {
  const [dark, setDark] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const preference = window.matchMedia(query);
    const update = () => setDark(preference.matches);
    preference.addEventListener('change', update);
    update();
    return () => preference.removeEventListener('change', update);
  }, []);
  return dark;
}
