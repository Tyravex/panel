import type { RouteObject } from "react-router-dom";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { AccountRecoveryForm } from "@/features/auth/components/AccountRecoveryForm";
import { ConfirmEmailChange } from "@/features/auth/components/ConfirmEmailChange";

export const authRoutes: RouteObject[] = [
  { path: "/confirm-email-change", element: <ConfirmEmailChange /> },
  { path: "/forgot-password", element: <AccountRecoveryForm mode="request" /> },
  { path: "/reset-password", element: <AccountRecoveryForm mode="reset" /> },
  { path: "/verify-email", element: <AccountRecoveryForm mode="verify" /> },
  { path: "/login", element: <LoginPage /> },
  { path: "/register", element: <RegisterPage /> },
];
