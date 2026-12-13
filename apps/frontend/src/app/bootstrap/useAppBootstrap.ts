import { useEffect, useState } from 'react';
import { useUser } from '@/shared/store/user';
import { useInstanceDefaults } from '@/shared/config/instanceDefaults';

export const useAppBootstrap = () => {
  const defaults = useInstanceDefaults();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let saved = false;
    try { saved = !!localStorage.getItem('tyravex.language'); }
    catch { /* Saved preferences can be unavailable in private browsers. */ }
    if (!saved && !useUser.getState().user) useUser.setState({ language: defaults.language });
    void useUser.getState().syncActiveLanguage().catch((error: unknown) => {
      console.error('Failed to initialize language:', error);
    }).finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [defaults.language]);
  return ready;
};
