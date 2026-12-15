import { useCallback, useSyncExternalStore } from "react";

const eventName = "tyravex:sidebar-layout";
const fallback = new Map<string, boolean>();

/** Presentation preference only. No account data or access decisions are stored here. */
export function useSidebarPreference(userId?: number) {
  const key = userId ? `tyravex.sidebar.collapsed:${userId}` : null;
  const subscribe = useCallback((notify: () => void) => {
    const changed = (event: StorageEvent) => {
      if (event.key === null || event.key === key) notify();
    };
    window.addEventListener("storage", changed);
    window.addEventListener(eventName, notify);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener(eventName, notify);
    };
  }, [key]);
  const get = useCallback(() => {
    if (!key) return false;
    if (fallback.has(key)) return fallback.get(key)!;
    try { return localStorage.getItem(key) === "1"; }
    catch { return false; }
  }, [key]);
  const collapsed = useSyncExternalStore(subscribe, get, () => false);
  const setCollapsed = (value: boolean) => {
    if (!key) return;
    try {
      localStorage.setItem(key, value ? "1" : "0");
      fallback.delete(key);
    } catch {
      // Storage can remain readable while writes fail, for example when its quota is exhausted.
      fallback.set(key, value);
    }
    window.dispatchEvent(new Event(eventName));
  };
  return { collapsed, setCollapsed };
}
