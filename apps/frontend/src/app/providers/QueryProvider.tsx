import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useEffect } from "react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { isAxiosError } from "axios";

const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        !(
          isAxiosError(error) &&
          [401, 403].includes(error.response?.status ?? 0)
        ) && count < 2,
    },
  },
});

interface Props {
  children: ReactNode;
}

export const QueryProvider = ({ children }: Props) => {
  useEffect(() => {
    const identity = () => {
      const state = useAuthStore.getState();
      return `${state.user?.id}:${state.sessionVersion}:${[...(state.user?.permissions ?? [])].sort().join("|")}`;
    };
    let previous = identity();
    const clear = () => {
      void client.cancelQueries({ queryKey: ["notification-history"] });
      client.removeQueries({ queryKey: ["notification-history"] });
    };
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ["notification-history"] });
    };
    const unsubscribe = useAuthStore.subscribe(() => {
      const next = identity();
      if (next !== previous) {
        previous = next;
        clear();
      }
    });
    window.addEventListener("tyravex:notification-invalidated", refresh);
    window.addEventListener("tyravex:notification-authorization", clear);
    return () => {
      unsubscribe();
      window.removeEventListener("tyravex:notification-invalidated", refresh);
      window.removeEventListener("tyravex:notification-authorization", clear);
    };
  }, []);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};
