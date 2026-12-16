import { api } from "@/shared/api/client";
import type {
  AuthLoginRequest,
  MfaChallenge,
  RegistrationInput,
} from "@shared/types";

export const loginApi = (data: AuthLoginRequest) =>
  api.post<{ success: boolean } | MfaChallenge>("/auth/login", data);

export const mfaVerifyApi = (data: { challengeToken: string; code: string }) =>
  api.post("/auth/mfa/verify", data);

export const registerApi = (data: RegistrationInput) =>
  api.post("/auth/register", data);

export const meApi = () => api.get("/auth/me");
