import { api } from "@/shared/api/client";
import { installSessionRecovery } from "@/shared/api/auth/sessionRecovery";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { expireSession } from "../model/expireSession";

let installed = false;
export function configureSessionRecovery() {
  if (installed) return;
  installed = true;
  installSessionRecovery(api, {
    snapshot: () => {
      const state = useAuthStore.getState();
      return {
        userId: state.user?.id ?? null,
        version: state.sessionVersion,
        active: !!state.user || state.isLoading,
      };
    },
    expired: expireSession,
  });
}
