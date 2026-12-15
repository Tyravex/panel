import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ServiceSummary } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { ServiceDescriptionEditor } from "./ServiceDescriptionEditor";
import { ServicePermissionNotice } from "../access/ServicePermissionNotice";

export function ServiceDescriptionDialog({
  service,
  onClose,
}: {
  service: ServiceSummary;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const guard = useUnsavedChanges(false);
  return (
    <Modal
      open
      busy={busy}
      title={t("services.description.edit")}
      description={service.name}
      onClose={() => {
        if (!busy) guard.requestAction(onClose);
      }}
    >
      {service.updatedAt ? (
        <ServiceDescriptionEditor
          service={{ ...service, updatedAt: service.updatedAt }}
          initiallyEditing
          onBusyChange={setBusy}
          onCancel={onClose}
          onSaved={onClose}
        />
      ) : (
        <ServicePermissionNotice />
      )}
    </Modal>
  );
}
