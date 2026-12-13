import { useQuery } from "@tanstack/react-query";
import type { ConfigurationSection } from "@shared/types";
import { configurationApi } from "../api/configuration.api";
export const configurationKey = (
  section: ConfigurationSection,
  sessionKey: string,
) => ["configuration", sessionKey, section] as const;
export function useConfiguration<K extends ConfigurationSection>(
  section: K,
  sessionKey: string,
) {
  return useQuery({
    queryKey: configurationKey(section, sessionKey),
    queryFn: ({ signal }) => configurationApi.read(section, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}
