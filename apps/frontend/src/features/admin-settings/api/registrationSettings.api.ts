import type { RegistrationSettings } from "@shared/types";
export type { RegistrationSettings } from "@shared/types";
import { api } from "@/shared/api/client";

export const getRegistrationSettingsApi = () =>
  api.get<RegistrationSettings>("/admin/registration-settings");

export const updateRegistrationSettingsApi = (registrationEnabled: boolean) =>
  api.patch<RegistrationSettings>("/admin/registration-settings", {
    registrationEnabled,
  });
