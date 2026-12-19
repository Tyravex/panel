import type {
  AccountLoginMethods,
  MethodLoginResult,
  AdminLoginMethods,
  PublicLoginMethods,
} from "@shared/types";
export type { AdminLoginMethods, PublicLoginMethods } from "@shared/types";
import { api } from "@/shared/api/client";
export const accountMethods = () =>
  api.get<AccountLoginMethods>("/user/security/login-methods");
export const adminMethods = () =>
  api.get<AdminLoginMethods>("/admin/authentication-methods");
export const publicMethods = (signal?: AbortSignal) =>
  api.get<PublicLoginMethods>("/auth/methods", { signal });
export const consumeMethodResult = (token: string) =>
  api.post<MethodLoginResult>("/auth/methods/result", { token });
