import type { ReactNode } from "react";
import { ThemeProvider } from "./ThemeProvider";
import { QueryProvider } from "./QueryProvider";
import { SessionIdleMonitor } from "@/features/auth/session-idle/SessionIdleMonitor";

export const AppProviders = ({ children }: { children: ReactNode }) => (
  <QueryProvider>
    <ThemeProvider>
      <SessionIdleMonitor />
      {children}
    </ThemeProvider>
  </QueryProvider>
);
