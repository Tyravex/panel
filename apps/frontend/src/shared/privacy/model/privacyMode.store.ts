import { create } from "zustand";

export const PRIVACY_STORAGE_KEY = "tyravex.privacy.v1";
export type PrivacyValueKind = "address" | "email" | "secret";
interface PrivacyPreferences {
  enabled: boolean;
  hideEmails: boolean;
}
interface PrivacyState extends PrivacyPreferences {
  setEnabled: (enabled: boolean) => void;
  toggle: () => boolean;
  setHideEmails: (hideEmails: boolean) => void;
  restore: () => void;
}
function read(): PrivacyPreferences {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(PRIVACY_STORAGE_KEY) ?? "null",
    );
    if (value && typeof value === "object") {
      const data = value as Partial<PrivacyPreferences>;
      return {
        enabled: data.enabled === true,
        hideEmails: data.hideEmails === true,
      };
    }
  } catch {
    /* Privacy controls still work when browser storage is unavailable. */
  }
  return { enabled: false, hideEmails: false };
}
export const usePrivacyMode = create<PrivacyState>((set, get) => {
  const update = (patch: Partial<PrivacyPreferences>) => {
    const value = {
      enabled: get().enabled,
      hideEmails: get().hideEmails,
      ...patch,
    };
    set(value);
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify(value));
    } catch {
      /* Keep the current tab preference. */
    }
  };
  return {
    ...read(),
    setEnabled: (enabled) => update({ enabled }),
    toggle: () => {
      const enabled = !get().enabled;
      update({ enabled });
      return enabled;
    },
    setHideEmails: (hideEmails) => update({ hideEmails }),
    restore: () => set(read()),
  };
});
export function usePrivateValue(kind: PrivacyValueKind = "address") {
  return usePrivacyMode(
    (state) => state.enabled && (kind !== "email" || state.hideEmails),
  );
}
