import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@/styles/global.css";
import "flag-icons/css/flag-icons.min.css";
import "@/shared/i18n";
import { Toaster } from "sonner";
import { configureSessionRecovery } from "@/features/auth/api/configureSessionRecovery";
import { initializePluginTranslations } from "@/app/i18n/initializePluginTranslations";

initializePluginTranslations();
configureSessionRecovery();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <Toaster richColors position="top-right" />
  </React.StrictMode>,
);
