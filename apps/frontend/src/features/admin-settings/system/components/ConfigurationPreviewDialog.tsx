import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ConfigurationPreview, AlertSettings } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { alertManagementApi } from "../../notifications/management/api/alertManagement.api";
import { ConfigurationChanges } from "./ConfigurationChanges";
import { ConfigurationConfirmation } from "./ConfigurationConfirmation";

export function ConfigurationPreviewDialog({
  preview,
  before,
  after,
  busy,
  password,
  onPasswordChange,
  onClose,
  onConfirm,
  error,
  title,
  actionLabel,
  children,
}: {
  preview: ConfigurationPreview | null;
  before: unknown;
  after: unknown;
  busy: boolean;
  password: string;
  onPasswordChange(value: string): void;
  onClose(): void;
  onConfirm(): void;
  error?: string;
  title?: string;
  actionLabel?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const identity = useAuthStore(
    (state) => `${state.user?.id}:${state.sessionVersion}`,
  );
  const directory = useQuery({
    queryKey: ["alert-management-directory", identity],
    queryFn: ({ signal }) => alertManagementApi.directory(signal),
    enabled: !!preview && preview.section === "alerts",
    retry: false,
    gcTime: 0,
  });
  return (
    <Modal
      open={!!preview}
      title={title ?? t("adminSettings.configuration.preview")}
      description={t("adminSettings.configuration.previewHelp")}
      busy={busy}
      onClose={onClose}
      footer={
        <ConfigurationConfirmation
          password={password}
          onPasswordChange={onPasswordChange}
          busy={busy}
          canConfirm={!!preview?.changes.length}
          onConfirm={onConfirm}
          onCancel={onClose}
          error={error}
          actionLabel={actionLabel}
        />
      }
    >
      <div className="space-y-4">
        <ConfigurationChanges
          changes={preview?.changes ?? []}
          section={preview?.section}
          version={preview?.version}
          beforeSettings={
            preview?.section === "alerts"
              ? (before as AlertSettings)
              : undefined
          }
          afterSettings={
            preview?.section === "alerts" ? (after as AlertSettings) : undefined
          }
          directory={directory.data}
        />
        {directory.isError && (
          <p className="text-xs text-status-warning">
            {t("adminSettings.changePreview.directoryUnavailable")}
          </p>
        )}
        {children}
      </div>
    </Modal>
  );
}
