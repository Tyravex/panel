import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
export function MinecraftOperationConfirm({
  title,
  description,
  serviceName,
  requireName = false,
  busy,
  destructive = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  serviceName: string;
  requireName?: boolean;
  busy: boolean;
  destructive?: boolean;
  onConfirm: (confirmation: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(),
    [confirmation, setConfirmation] = useState(""),
    [invalid, setInvalid] = useState(false);
  return (
    <ConfirmDialog
      open
      title={title}
      description={
        <div className="space-y-4">
          <p>{description}</p>
          {requireName && (
            <label className="block">
              {t("services.minecraftTools.confirmService", {
                name: serviceName,
              })}
              <input
                className="mc-input mt-2 w-full"
                autoComplete="off"
                value={confirmation}
                onChange={(e) => {
                  setConfirmation(e.target.value);
                  setInvalid(false);
                }}
              />
              {invalid && (
                <span role="alert" className="mt-2 block text-red-300">
                  {t("services.minecraftTools.errors.MC_CONFIRMATION_REQUIRED")}
                </span>
              )}
            </label>
          )}
        </div>
      }
      confirmLabel={t("services.minecraftTools.confirmAction")}
      busy={busy}
      destructive={destructive}
      onCancel={onCancel}
      onConfirm={() => {
        if (requireName && confirmation !== serviceName) {
          setInvalid(true);
          return;
        }
        onConfirm(confirmation);
      }}
    />
  );
}
