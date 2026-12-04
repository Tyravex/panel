import { Link } from "react-router-dom";
import { Columns2, PanelTop, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { X } from "lucide-react";
import type { WorkspacePreferences } from "../preferences/useWorkspacePreferences";

export function WorkspaceAppearance({
  open,
  onClose,
  preferences,
  onChange,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  preferences: WorkspacePreferences;
  onChange: (value: Partial<WorkspacePreferences>) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const label = (key: string) => t(`services.workspace.appearance.${key}`);
  return (
    <Dialog open={open} onClose={onClose} className="relative z-[80]">
      <DialogBackdrop className="fixed inset-0 bg-black/70 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="max-h-[90svh] w-full max-w-md space-y-5 overflow-y-auto rounded-2xl border border-border-subtle bg-surface p-5 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
              <SlidersHorizontal size={19} aria-hidden="true" />
              {label("title")}
            </DialogTitle>
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={onClose}
              className="rounded-lg p-2 hover:bg-white/5"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">
              {label("navigation")}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {(["side", "top"] as const).map((mode) => {
                const Icon = mode === "side" ? Columns2 : PanelTop;
                return (
                  <button
                    type="button"
                    key={mode}
                    aria-pressed={preferences.navigation === mode}
                    onClick={() => onChange({ navigation: mode })}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm ${preferences.navigation === mode ? "border-primary/50 bg-primary/10 text-primary" : "border-border-subtle"}`}
                  >
                    <Icon size={18} />
                    {label(mode)}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {(["showResources", "compact", "advanced"] as const).map((key) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between gap-3 text-sm"
            >
              <span>{label(key)}</span>
              <input
                type="checkbox"
                checked={preferences[key]}
                onChange={(event) => onChange({ [key]: event.target.checked })}
                className="size-4 accent-primary"
              />
            </label>
          ))}
          <Link
            to="/settings?tab=appearance"
            className="block text-sm text-primary"
          >
            {t("services.appearanceProfile.title")}
          </Link>
          <p className="text-xs leading-5 text-text-secondary">
            {label("local")}
          </p>
          <button
            type="button"
            onClick={onReset}
            className="text-sm text-primary"
          >
            {label("reset")}
          </button>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
