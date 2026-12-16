import type { LanguageOption } from "@shared/types";
export type { LanguageOption } from "@shared/types";
import { api } from "@/shared/api/client";

export const getLanguageOptions = async (): Promise<LanguageOption[]> => {
  const response = await api.get<LanguageOption[]>(
    "/languages/available-options",
  );

  return response.data;
};
