import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { FlaskConical } from "lucide-react";
import { Modal } from "@/shared/ui/dialog/Modal";
import { formStyles } from "@/shared/ui/form/styles";
import { alertTestApi } from "./api/alertTest.api";
import {
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_CATEGORIES,
  type NotificationSeverity,
  type NotificationCategory,
  type NotificationChannel,
} from "@shared/types";

export function AlertTestAction() {
  const { t } = useTranslation(),
    client = useQueryClient();
  const [open, setOpen] = useState(false),
    [password, setPassword] = useState("");
  const [severity, setSeverity] = useState<NotificationSeverity>("info"),
    [channel, setChannel] = useState<NotificationChannel>("panel"),
    [category, setCategory] = useState<NotificationCategory>("GENERAL");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [queued, setQueued] = useState(false);
  const execute = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(false);
    setQueued(false);
    try {
      const result = await alertTestApi.send(password, {
        severity,
        channel,
        category,
      });
      if (result.status === "FAILED") {
        setError(true);
        return;
      }
      setOpen(false);
      setQueued(true);
      await client.invalidateQueries({
        queryKey: ["system-operations-history"],
      });
    } catch {
      setError(true);
    } finally {
      setPassword("");
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <button
        type="button"
        className={formStyles.secondary}
        onClick={() => {
          setOpen(true);
          setError(false);
          setQueued(false);
        }}
      >
        <FlaskConical size={15} aria-hidden="true" />
        {t("adminSettings.workspace.testAlert")}
      </button>
      {queued && (
        <p role="status" className="text-xs text-text-secondary">
          {t("adminSettings.workspace.testQueued")}{" "}
          <Link
            to="/admin/operations?kind=SYSTEM_ALERT"
            className="text-primary underline"
          >
            {t("adminSettings.workspace.viewOperations")}
          </Link>
        </p>
      )}
      <Modal
        open={open}
        busy={busy}
        onClose={() => {
          setOpen(false);
          setPassword("");
          setError(false);
        }}
        title={t("adminSettings.workspace.testAlert")}
        description={t("adminSettings.workspace.testAlertHelp")}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void execute();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span>{t("adminSettings.alertManagement.severity")}</span>
              <select
                className={formStyles.input}
                value={severity}
                onChange={(event) =>
                  setSeverity(event.target.value as NotificationSeverity)
                }
              >
                {NOTIFICATION_SEVERITIES.map((value) => (
                  <option key={value} value={value}>
                    {t(`Navbar.Notifications.filter_${value}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span>{t("adminSettings.alertManagement.category")}</span>
              <select
                className={formStyles.input}
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as NotificationCategory)
                }
              >
                {NOTIFICATION_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {t(
                      `userSettings.notificationPreferences.categories.${value}`,
                    )}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span>
                {t("userSettings.notificationPreferences.management.channels")}
              </span>
              <select
                className={formStyles.input}
                value={channel}
                onChange={(event) =>
                  setChannel(event.target.value as NotificationChannel)
                }
              >
                {(["panel", "toast", "sound", "email", "discord"] as const).map(
                  (value) => (
                    <option key={value} value={value}>
                      {t(
                        `userSettings.notificationPreferences.channels.${value}`,
                      )}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          <p className="text-xs text-text-secondary">
            {t("adminSettings.alertManagement.testScopeHelp")}
          </p>
          <label className="block space-y-2 text-sm">
            <span>{t("adminSettings.configuration.confirmPassword")}</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              disabled={busy}
              onChange={(event) => setPassword(event.target.value)}
              className={formStyles.input}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-status-danger">
              {t("adminSettings.workspace.testFailed")}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !password}
            className={formStyles.primary}
          >
            {t(busy ? "common.saving" : "common.confirm")}
          </button>
        </form>
      </Modal>
    </div>
  );
}
