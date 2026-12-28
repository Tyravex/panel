import { loginApi, meApi, mfaVerifyApi } from "../api/auth.api";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUser } from "@/shared/store/user";
import { api } from "@/shared/api/client";

import type { AuthLoginRequest } from "@shared/types";

export const useAuth = () => {
  const hydrate = async (sessionVersion: number) => {
    // Fetch the authenticated user using that cookie.
    const response = await meApi();

    // Ignore responses belonging to an invalidated session.
    if (useAuthStore.getState().sessionVersion !== sessionVersion) {
      return false;
    }

    const user = response.data;

    useAuthStore.getState().setUser(user);
    useUser.getState().setUser(user);

    // Remove tokens left by the old localStorage-based login flow.
    localStorage.removeItem("token");
    localStorage.removeItem("access_token");
    return true;
  };
  const handleLogin = async (data: AuthLoginRequest) => {
    const version = useAuthStore.getState().sessionVersion;
    const response = await loginApi(data);
    if (useAuthStore.getState().sessionVersion !== version) return false;
    if (
      response.data &&
      "mfaRequired" in response.data &&
      response.data.mfaRequired
    )
      return response.data;
    return hydrate(version);
  };
  const completeMfa = async (challengeToken: string, code: string) => {
    const version = useAuthStore.getState().sessionVersion;
    await mfaVerifyApi({ challengeToken, code });
    return hydrate(version);
  };
  const completeMethodMfa = async (challengeToken: string, code: string) => {
    const version = useAuthStore.getState().sessionVersion;
    await api.post("/auth/methods/mfa", { challengeToken, code });
    return hydrate(version);
  };
  return {
    login: handleLogin,
    completeMfa,
    completeMethodMfa,
    restoreMethodSession: () => hydrate(useAuthStore.getState().sessionVersion),
  };
};
