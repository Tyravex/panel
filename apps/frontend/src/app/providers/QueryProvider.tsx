import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";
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

export const QueryProvider = ({ children }: Props) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
