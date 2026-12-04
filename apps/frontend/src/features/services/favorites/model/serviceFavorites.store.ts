import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const safeId = /^[a-zA-Z0-9_-]{1,100}$/;
function sanitize(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => /^[1-9]\d*$/.test(key))
      .map(([key, ids]) => [
        key,
        Array.isArray(ids)
          ? [
              ...new Set(
                ids.filter(
                  (id): id is string =>
                    typeof id === "string" && safeId.test(id),
                ),
              ),
            ].slice(0, 500)
          : [],
      ]),
  );
}
interface Favorites {
  byUser: Record<string, string[]>;
  toggle: (userId: number, id: string) => void;
}
export const useServiceFavorites = create<Favorites>()(
  persist(
    (set) => ({
      byUser: {},
      toggle: (userId, id) => {
        if (!Number.isSafeInteger(userId) || userId < 1 || !safeId.test(id))
          return;
        set((state) => {
          const ids = state.byUser[userId] ?? [];
          const next = ids.includes(id)
            ? ids.filter((value) => value !== id)
            : [...ids, id].slice(-500);
          return { byUser: { ...state.byUser, [userId]: next } };
        });
      },
    }),
    {
      name: "tyravex.service-favorites.v1",
      storage: createJSONStorage(() => ({
        getItem: (key) => {
          try {
            return localStorage.getItem(key);
          } catch {
            return null;
          }
        },
        setItem: (key, value) => {
          try {
            localStorage.setItem(key, value);
          } catch {
            /* Keep the active session usable when storage is unavailable. */
          }
        },
        removeItem: (key) => {
          try {
            localStorage.removeItem(key);
          } catch {
            /* Storage can be disabled by the browser. */
          }
        },
      })),
      partialize: (state) => ({ byUser: state.byUser }),
      merge: (persisted, current) => ({
        ...current,
        byUser: sanitize((persisted as Partial<Favorites> | undefined)?.byUser),
      }),
    },
  ),
);
