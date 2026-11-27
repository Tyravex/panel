import { useEffect } from "react";
import {
  PRIVACY_STORAGE_KEY,
  usePrivacyMode,
} from "../model/privacyMode.store";

export function usePrivacyShortcut(onToggle: () => void) {
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        !event.shiftKey ||
        event.altKey ||
        event.key.toLowerCase() !== "h" ||
        event.repeat ||
        event.isComposing ||
        event.defaultPrevented
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"]',
        )
      )
        return;
      event.preventDefault();
      onToggle();
    };
    const storage = (event: StorageEvent) => {
      if (event.key === PRIVACY_STORAGE_KEY || event.key === null)
        usePrivacyMode.getState().restore();
    };
    document.addEventListener("keydown", keyboard);
    window.addEventListener("storage", storage);
    return () => {
      document.removeEventListener("keydown", keyboard);
      window.removeEventListener("storage", storage);
    };
  }, [onToggle]);
}
