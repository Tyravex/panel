import { api } from "@/shared/api/client";
import type { MfaChallenge } from "@shared/types";

export const loginApi = (data: { usernameOrEmail: string; password: string }) =>
  api.post<{ success: boolean } | MfaChallenge>("/auth/login", data);

export const mfaVerifyApi = (data: { challengeToken: string; code: string }) =>
  api.post("/auth/mfa/verify", data);

export const registerApi = (data: {
  username: string;
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
}) => api.post("/auth/register", data);

export const meApi = () => api.get("/auth/me");
