import type { ReactNode } from "react";
import { ThemeProvider } from "./ThemeProvider";
import { QueryProvider } from "./QueryProvider";
import { BrandingProvider } from "./BrandingProvider";
import { SessionIdleMonitor } from "@/features/auth/session-idle/SessionIdleMonitor";
import { ToastProvider } from "./ToastProvider";

export const AppProviders = ({ children }: { children: ReactNode }) => (
  <QueryProvider>
    <BrandingProvider>
      <ThemeProvider>
        <SessionIdleMonitor />
        {children}
        <ToastProvider />
      </ThemeProvider>
    </BrandingProvider>
  </QueryProvider>
);
