import type { ReactNode } from "react";
import { ThemeProvider } from "./ThemeProvider";
import { QueryProvider } from "./QueryProvider";
import { BrandingProvider } from './BrandingProvider';
import { SessionIdleMonitor } from "@/features/auth/session-idle/SessionIdleMonitor";

export const AppProviders = ({ children }: { children: ReactNode }) => (
  <QueryProvider>
    <BrandingProvider>
    <ThemeProvider>
      <SessionIdleMonitor />
      {children}
    </ThemeProvider>
    </BrandingProvider>
  </QueryProvider>
);
