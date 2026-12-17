import type { CSSProperties } from "react";
import { Toaster } from "sonner";
import { useTranslation } from "react-i18next";
import { useToastPlacement } from "./viewport";
import "./toast.css";

export function PanelToaster() {
  const { t } = useTranslation();
  const placement = useToastPlacement();
  const offset = {
    bottom: `calc(${placement.bottom}px + env(safe-area-inset-bottom, 0px))`,
    right: "max(16px, env(safe-area-inset-right, 0px))",
    left: "max(16px, env(safe-area-inset-left, 0px))",
  };
  return (
    <Toaster
      theme="dark"
      position="bottom-right"
      visibleToasts={placement.visible}
      gap={10}
      className="panel-toaster"
      containerAriaLabel={t("Navbar.Notifications.title")}
      style={
        {
          "--panel-toast-max-height": `${placement.maxHeight}px`,
        } as CSSProperties
      }
      offset={offset}
      mobileOffset={offset}
      toastOptions={{
        unstyled: true,
        className: "panel-toast-shell",
        closeButtonAriaLabel: t("common.close"),
      }}
    />
  );
}
