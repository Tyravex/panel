import { useTranslation } from "react-i18next";
import { Modal } from "@/shared/ui/dialog/Modal";
import type { useSystemOperationActions } from "../hooks/useSystemOperationActions";

export function OperationActionDialog({
  actions,
}: {
  actions: ReturnType<typeof useSystemOperationActions>;
}) {
  const { t } = useTranslation();
  return (
    <Modal
      open={!!actions.action}
      title={
        actions.action?.type === "verifyMail"
          ? t("adminSettings.workspace.operations.verifyMail")
          : t(`adminSettings.operations.${actions.action?.type ?? "create"}`)
      }
      description={t(
        actions.action?.type === "verifyMail"
          ? "adminSettings.workspace.operations.verifyMailHelp"
          : "adminSettings.operations.confirmationHelp",
      )}
      busy={actions.busy}
      onClose={actions.close}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void actions.execute();
        }}
      >
        <label className="block space-y-2 text-sm">
          <span>{t("adminSettings.configuration.confirmPassword")}</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={actions.password}
            onChange={(event) => actions.setPassword(event.target.value)}
            disabled={actions.busy}
            className="w-full rounded-xl border border-border-subtle bg-background px-3 py-2"
          />
        </label>
        {actions.error && (
          <p role="alert" className="text-sm text-status-danger">
            {t("adminSettings.operations.error")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={actions.busy}
            onClick={actions.close}
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={actions.busy || !actions.password}
            className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {t("common.confirm")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
