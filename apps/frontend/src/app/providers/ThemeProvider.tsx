import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { themeStyle, type PanelTheme } from "@/features/themes/theme";
import { useAvailableThemes } from "@/features/themes/useAvailableThemes";

interface Props {
  children: ReactNode;
}

export const ThemeProvider = ({ children }: Props) => {
  const userId = useAuthStore((s) => s.user?.id);
  const fallback = useQuery({
    queryKey: ["theme-default"],
    queryFn: async ({ signal }) =>
      (await api.get<PanelTheme>("/themes/default", { signal })).data,
    staleTime: 60000,
  });
  const selected = useAvailableThemes(true);
  const tokens =
    (userId ? selected.data?.effective : fallback.data)?.tokens ??
    fallback.data?.tokens;
  useEffect(() => {
    if (!tokens) return;
    const style = themeStyle(tokens);
    for (const [key, value] of Object.entries(style))
      document.documentElement.style.setProperty(key, String(value));
    return () => {
      for (const key of Object.keys(style))
        document.documentElement.style.removeProperty(key);
    };
  }, [tokens]);
  return <div className="dark">{children}</div>;
};
