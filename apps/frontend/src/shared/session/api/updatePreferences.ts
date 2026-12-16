import { api } from "@/shared/api/client";

import type { UserPreferencesUpdate } from "@shared/types";
export type { UserPreferencesUpdate } from "@shared/types";

export const updatePreferences = async (
  data: UserPreferencesUpdate,
): Promise<void> => {
  await api.patch("/user/preferences", data, {
    withCredentials: true,
  });
};
