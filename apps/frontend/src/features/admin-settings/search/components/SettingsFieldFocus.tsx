import { useEffect } from "react";
import { useLocation } from "react-router-dom";
/** Wait for the async editor to mount; search never embeds a CSS selector supplied by the URL. */
export function SettingsFieldFocus() {
  const location = useLocation();
  useEffect(() => {
    const field = new URLSearchParams(location.search).get("field");
    if (!field || !/^[a-zA-Z][a-zA-Z0-9]{0,80}$/.test(field)) return;
    const focus = () => {
      const container = [
        ...document.querySelectorAll<HTMLElement>("[data-setting-field]"),
      ].find((element) => element.dataset.settingField === field);
      if (!container) return false;
      // Information buttons precede some inputs in the DOM; prefer the field itself.
      const input = container.querySelector<HTMLElement>(
        "input:not(:disabled),select:not(:disabled),textarea:not(:disabled)",
      );
      container?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      if (!input) container.tabIndex = -1;
      (input ?? container).focus({ preventScroll: true });
      return true;
    };
    if (focus()) return;
    const observer = new MutationObserver(() => {
      if (focus()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), 10000);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [location.key, location.search]);
  return null;
}
