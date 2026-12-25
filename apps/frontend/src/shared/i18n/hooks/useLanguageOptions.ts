import { useCallback, useEffect, useRef, useState } from "react";
import {
  fallbackLanguage,
  getAvailableLanguageOptions,
} from "../model/availableLanguages";

const fallbackOption = { ...fallbackLanguage, enabled: true };

/** Refreshes plugin availability while ignoring superseded and unmounted requests. */
export function useLanguageOptions(onLoaded: () => Promise<void>) {
  const [options, setOptions] = useState([fallbackOption]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const mounted = useRef(false);
  const version = useRef(0);
  const load = useCallback(async () => {
    const request = ++version.current;
    try {
      const available = await getAvailableLanguageOptions();
      if (!mounted.current || request !== version.current) return;
      setOptions(available);
      void onLoaded().catch((error: unknown) =>
        console.error("Failed to synchronize active language:", error),
      );
    } catch (error) {
      console.error("Failed to load language options:", error);
      if (mounted.current && request === version.current) {
        setOptions([fallbackOption]);
        setLoadError(true);
      }
    } finally {
      if (mounted.current && request === version.current) setLoading(false);
    }
  }, [onLoaded]);
  useEffect(() => {
    mounted.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Only awaited availability results update state.
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);
  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    await load();
  }, [load]);
  return { options, loading, loadError, refresh };
}
