import type { Language } from "@shared/types";
export type { Language } from "@shared/types";
import { api } from "@/shared/api/client";

export const getLanguages = async (): Promise<Language[]> => {
  const response = await api.get<Language[]>("/languages");

  return response.data;
};
