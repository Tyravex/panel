import { api } from "@/shared/api/client";

import type { ProfileResponse, UpdateProfileInput } from "@shared/types";
export type { ProfileResponse, UpdateProfileInput } from "@shared/types";

export const updateProfileApi = async (
  input: UpdateProfileInput,
): Promise<ProfileResponse> => {
  const { data } = await api.patch<ProfileResponse>("/user/profile", input);

  return data;
};
