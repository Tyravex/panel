import axios from "axios";
import type { PanelBranding } from "@shared/types";
import { api } from "@/shared/api/client";

// Public branding must never trigger session refresh or logout interceptors.
const publicApi = axios.create({
  baseURL: api.defaults.baseURL,
  timeout: 8000,
});

export async function getPublicBranding(
  signal: AbortSignal,
): Promise<PanelBranding> {
  return (await publicApi.get<PanelBranding>("/branding", { signal })).data;
}

export function brandingAssetUrl(
  path: string | null,
  size?: 32 | 180 | 512,
): string | null {
  if (
    !path ||
    !/^\/branding\/assets\/(logo|icon|background)\/[a-f0-9]{64}$/.test(path)
  )
    return null;
  return `${(api.defaults.baseURL ?? "").replace(/\/$/, "")}${path}${size ? `?size=${size}` : ""}`;
}
