import { create } from "zustand";
import type { ResolvedNotificationPreferences } from "@shared/types";
export const useNotificationPreferencesStore = create<{
  ownerKey: string | null;
  showSuccess: boolean;
  revision: number;
  preferences: ResolvedNotificationPreferences | null;
  administrativePreferences: ResolvedNotificationPreferences | null;
}>(() => ({
  ownerKey: null,
  showSuccess: true,
  revision: 0,
  preferences: null,
  administrativePreferences: null,
}));

export function publishNotificationPreferences(
  ownerKey: string,
  preferences: ResolvedNotificationPreferences,
  changed = false,
  administrative = false,
) {
  useNotificationPreferencesStore.setState((state) => ({
    ...(state.ownerKey !== ownerKey
      ? {
          preferences: null,
          administrativePreferences: null,
          showSuccess: true,
        }
      : {}),
    ownerKey,
    ...(administrative
      ? { administrativePreferences: preferences }
      : { preferences, showSuccess: preferences.showSuccess }),
    revision: state.revision + (changed ? 1 : 0),
  }));
}
