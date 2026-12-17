import {
  CircleCheck,
  CircleX,
  Info,
  LoaderCircle,
  TriangleAlert,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast as transport } from "sonner";
import { useToastLifetime } from "./useToastLifetime";
import type { ToastKind, ToastOptions } from "./model";

const icons = {
  success: CircleCheck,
  error: CircleX,
  info: Info,
  warning: TriangleAlert,
  loading: LoaderCircle,
};
export function ToastCard({
  id,
  kind,
  message,
  options,
  duration,
}: {
  id: string | number;
  kind: ToastKind;
  message: string;
  options: ToastOptions;
  duration: number;
}) {
  const { t } = useTranslation();
  const Icon = icons[kind];
  const lifetime = useToastLifetime(
    id,
    duration,
    JSON.stringify([kind, message, options.description, options.context]),
  );
  return (
    <div
      data-panel-toast={kind}
      className="panel-toast-card"
      role={kind === "error" ? "alert" : "status"}
      onMouseEnter={() => lifetime.pause("hover")}
      onMouseLeave={() => lifetime.resume("hover")}
      onFocusCapture={() => lifetime.pause("focus")}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          lifetime.resume("focus");
      }}
    >
      <Icon
        aria-hidden="true"
        size={18}
        className={`panel-toast-icon ${kind === "loading" ? "panel-toast-spinner" : ""}`}
      />
      <div className="panel-toast-content">
        <p className="panel-toast-title">{message}</p>
        {options.context && (
          <p className="panel-toast-context">
            {options.context.name ? `${options.context.name} — ` : ""}
            {options.context.id.slice(0, 8)}
          </p>
        )}
        {options.description && (
          <p className="panel-toast-description">{options.description}</p>
        )}
        {options.action && (
          <button
            type="button"
            className="panel-toast-action"
            onClick={options.action.onClick}
          >
            {options.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        className="panel-toast-close"
        aria-label={t("common.close")}
        onClick={() => {
          transport.dismiss(id);
        }}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
