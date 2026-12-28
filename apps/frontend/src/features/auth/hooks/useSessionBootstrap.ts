import { useEffect } from "react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUser } from "@/shared/store/user";
import { meApi } from "@/features/auth/api/auth.api";
import { refreshCurrentUser } from "../model/refreshCurrentUser";

// Share the pending session check across StrictMode effect remounts.
let pendingSessionCheck: ReturnType<typeof meApi> | null = null;

const getSessionCheck = () => {
  if (!pendingSessionCheck) {
    const request = meApi();
    pendingSessionCheck = request;

    void request
      .finally(() => {
        if (pendingSessionCheck === request) {
          pendingSessionCheck = null;
        }
      })
      .catch(() => {
        // The component handles the original request rejection.
      });
  }

  return pendingSessionCheck;
};

export const useSessionBootstrap = () => {
  const userId = useAuthStore((state) => state.user?.id);
  useEffect(() => {
    if (!userId) return;
    let lastRefresh = 0;
    const refresh = () => {
      if (
        document.visibilityState === "hidden" ||
        Date.now() - lastRefresh < 5000
      )
        return;
      lastRefresh = Date.now();
      // Focus refreshes permissions; background polling must not keep idle sessions alive.
      void refreshCurrentUser().catch(() => {});
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId]);
  useEffect(() => {
    const initialState = useAuthStore.getState();

    if (!initialState.isLoading) {
      return;
    }

    let cancelled = false;
    const sessionVersion = initialState.sessionVersion;

    const isCurrentSession = () => {
      const state = useAuthStore.getState();

      return (
        !cancelled && state.sessionVersion === sessionVersion && state.isLoading
      );
    };

    getSessionCheck()
      .then(({ data }) => {
        if (!isCurrentSession()) return;

        useAuthStore.getState().setUser(data);
        useUser.getState().setUser(data);
      })
      .catch(() => {
        if (!isCurrentSession()) return;

        useAuthStore.getState().setUser(null);
        useUser.getState().setUser(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);
};
