import {
  appearanceSessionCurrent,
  loadWorkspaceAppearance,
  saveWorkspaceAppearance,
} from "./workspaceAppearanceSync";
import {
  useCallback,
  useMemo,
  useSyncExternalStore,
  useEffect,
  useState,
} from "react";
import { useAuthStore } from "@/shared/session/model/auth.store";

import type { ServiceAppearancePreferences as WorkspacePreferences } from "@shared/types";
export type { ServiceAppearancePreferences as WorkspacePreferences } from "@shared/types";

export const defaultWorkspacePreferences: WorkspacePreferences = {
  navigation: "side",
  showResources: true,
  compact: false,
  advanced: false,
  autoScroll: true,
  wrapLines: true,
  timestamps: true,
  fontSize: 14,
};
const changeEvent = "tyravex:workspace-preferences";
const versions = new Map<string, number>();
const unsavedVersions = new Map<string, number>();
const memory = new Map<string, string>();

export function parseWorkspacePreferences(
  raw: string | null,
): WorkspacePreferences {
  try {
    const value = JSON.parse(raw ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value))
      return { ...defaultWorkspacePreferences };
    const result = { ...defaultWorkspacePreferences };
    if (value.navigation === "top" || value.navigation === "side")
      result.navigation = value.navigation;
    for (const key of [
      "showResources",
      "compact",
      "advanced",
      "autoScroll",
      "wrapLines",
      "timestamps",
    ] as const)
      if (typeof value[key] === "boolean") result[key] = value[key];
    if ([12, 14, 16].includes(value.fontSize)) result.fontSize = value.fontSize;
    return result;
  } catch {
    return { ...defaultWorkspacePreferences };
  }
}

function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Preferences are scoped to an account and browser; console content is never persisted. */
export function useWorkspacePreferences() {
  const userId = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const [loading, setLoading] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const key = `tyravex:service-workspace:v1:${userId ?? "guest"}`;
  const subscribe = useCallback(
    (notify: () => void) => {
      const onStorage = (event: StorageEvent) => {
        if (event.key === key || event.key === null) {
          memory.delete(key);
          notify();
        }
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener(changeEvent, notify);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(changeEvent, notify);
      };
    },
    [key],
  );
  const snapshot = useCallback(() => read(key), [key]);
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const preferences = useMemo(() => parseWorkspacePreferences(raw), [raw]);
  const publish = useCallback(
    (value: WorkspacePreferences) => {
      const next = JSON.stringify(
        parseWorkspacePreferences(JSON.stringify(value)),
      );
      try {
        localStorage.setItem(key, next);
        memory.delete(key);
      } catch {
        memory.set(key, next);
      }
      window.dispatchEvent(new Event(changeEvent));
    },
    [key],
  );
  useEffect(() => {
    if (userId === undefined) return;
    let active = true;
    const load = () => {
      if (unsavedVersions.has(key)) {
        setLoading(false);
        return;
      }
      const version = versions.get(key) ?? 0;
      setLoading(true);
      void loadWorkspaceAppearance(userId, session, version)
        .then((value) => {
          if (
            active &&
            appearanceSessionCurrent(userId, session) &&
            version === (versions.get(key) ?? 0) &&
            value &&
            !unsavedVersions.has(key)
          )
            publish(parseWorkspacePreferences(JSON.stringify(value)));
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [userId, session, publish, key]);
  const save = useCallback(
    async (value: WorkspacePreferences) => {
      const version = (versions.get(key) ?? 0) + 1;
      versions.set(key, version);
      unsavedVersions.set(key, version);
      const validated = parseWorkspacePreferences(JSON.stringify(value));
      publish(validated);
      setSyncError(false);
      if (userId === undefined) return;
      try {
        await saveWorkspaceAppearance(userId, session, validated);
        if (unsavedVersions.get(key) === version) unsavedVersions.delete(key);
      } catch (reason) {
        if (appearanceSessionCurrent(userId, session)) setSyncError(true);
        throw reason;
      }
    },
    [userId, session, publish, key],
  );
  const update = useCallback(
    (patch: Partial<WorkspacePreferences>) => {
      void save({ ...parseWorkspacePreferences(read(key)), ...patch }).catch(
        () => {},
      );
    },
    [key, save],
  );
  const reset = useCallback(
    () => update(defaultWorkspacePreferences),
    [update],
  );
  return { preferences, update, reset, save, loading, syncError };
}
