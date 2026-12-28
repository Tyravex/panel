import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ALERT_DELIVERY_STATUSES,
  NOTIFICATION_SEVERITIES,
  SYSTEM_ALERT_EVENTS,
  type AlertDeliveryRecord,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { formStyles } from "@/shared/ui/form/styles";
import { alertManagementApi } from "../api/alertManagement.api";
import { alertEventField } from "../lib/alertRuleDefaults";

export function AlertDeliveryHistory() {
  const { t, i18n } = useTranslation();
  const tr = (key: string) => t(`adminSettings.alertManagement.${key}`);
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const permissions = user?.permissions ?? [];
  const canRead = permissions.includes("mail:read"),
    canRetry =
      permissions.includes("mail:manage") &&
      permissions.includes("system:manage");
  const [status, setStatus] = useState(""),
    [event, setEvent] = useState(""),
    [severity, setSeverity] = useState(""),
    [userId, setUserId] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [cursor, setCursor] = useState<string | undefined>();
  const [selected, setSelected] = useState<AlertDeliveryRecord | null>(null),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const identity = `${user?.id}:${session}`;
  const query = useQuery({
    queryKey: [
      "alert-deliveries",
      identity,
      status,
      event,
      severity,
      userId,
      from,
      to,
      cursor,
    ],
    queryFn: ({ signal }) =>
      alertManagementApi.deliveries(
        {
          ...(status ? { status } : {}),
          ...(event ? { event } : {}),
          ...(severity ? { severity } : {}),
          ...(userId ? { userId } : {}),
          ...(from ? { from: new Date(from).toISOString() } : {}),
          ...(to ? { to: new Date(to).toISOString() } : {}),
          ...(cursor ? { cursor } : {}),
        },
        signal,
      ),
    enabled: canRead,
    retry: false,
    gcTime: 0,
  });
  const time = (value: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(value));
  const resetPage = () => setCursor(undefined);
  async function retry() {
    if (!selected || !password || busy) return;
    setBusy(true);
    setError(false);
    try {
      await alertManagementApi.retryDelivery(selected.id, password);
      const current = useAuthStore.getState();
      if (current.user?.id === user?.id && current.sessionVersion === session) {
        setSelected(null);
        await query.refetch();
      }
    } catch {
      setError(true);
    } finally {
      setPassword("");
      setBusy(false);
    }
  }
  if (!canRead)
    return (
      <p className="text-xs text-text-secondary">
        {tr("deliveryAccessRequired")}
      </p>
    );
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">{tr("deliveryHistory")}</h3>
      <p className="text-xs text-text-secondary">{tr("deliveryHistoryHelp")}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs">
          <span>{tr("rule")}</span>
          <select
            className={formStyles.input}
            value={event}
            onChange={(input) => {
              setEvent(input.target.value);
              resetPage();
            }}
          >
            <option value="">{tr("all")}</option>
            {SYSTEM_ALERT_EVENTS.map((key) => (
              <option key={key} value={key}>
                {t(
                  `adminSettings.configuration.fields.${alertEventField[key]}`,
                )}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span>{tr("severity")}</span>
          <select
            className={formStyles.input}
            value={severity}
            onChange={(input) => {
              setSeverity(input.target.value);
              resetPage();
            }}
          >
            <option value="">{tr("all")}</option>
            {NOTIFICATION_SEVERITIES.map((key) => (
              <option key={key} value={key}>
                {t(`Navbar.Notifications.filter_${key}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span>{tr("individuals")} · ID</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={10}
            value={userId}
            className={formStyles.input}
            onChange={(input) => {
              if (/^[0-9]*$/.test(input.target.value)) {
                setUserId(input.target.value);
                resetPage();
              }
            }}
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs">
          <span>{tr("state")}</span>
          <select
            className={formStyles.input}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              resetPage();
            }}
          >
            <option value="">{tr("all")}</option>
            {ALERT_DELIVERY_STATUSES.map((value) => (
              <option value={value} key={value}>
                {tr(`deliveryStatus.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span>{tr("startsAt")}</span>
          <input
            type="datetime-local"
            className={formStyles.input}
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              resetPage();
            }}
          />
        </label>
        <label className="space-y-1 text-xs">
          <span>{tr("endsAt")}</span>
          <input
            type="datetime-local"
            className={formStyles.input}
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              resetPage();
            }}
          />
        </label>
      </div>
      {query.isLoading && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-xs text-status-danger">
          {tr("deliveryLoadFailed")}
        </p>
      )}
      {query.data?.items.map((row) => (
        <details
          key={row.id}
          className="rounded-xl border border-border-subtle p-3 text-xs"
        >
          <summary className="cursor-pointer space-x-2">
            <strong>
              {row.notification.resourceName ??
                row.notification.eventKey ??
                `#${row.notification.id}`}
            </strong>
            <span>
              #{row.notification.userId} · {tr(`deliveryStatus.${row.status}`)}{" "}
              · {time(row.createdAt)}
            </span>
          </summary>
          <p className="mt-2 text-text-secondary">
            {tr("attempts")}: {row.attempts} · {row.channel} ·{" "}
            {row.lastErrorCode ?? "—"}
          </p>
          <ol className="my-2 space-y-1">
            {row.history.map((attempt) => (
              <li key={attempt.attempt}>
                #{attempt.attempt} · {tr(`deliveryStatus.${attempt.status}`)} ·{" "}
                {time(attempt.startedAt)}
                {attempt.errorCode ? ` · ${attempt.errorCode}` : ""}
              </li>
            ))}
          </ol>
          {canRetry &&
            row.status === "FAILED" &&
            row.lastErrorCode !== "DELIVERY_RESULT_UNKNOWN" &&
            row.attempts < 5 && (
              <button
                type="button"
                className={formStyles.secondary}
                onClick={() => {
                  setSelected(row);
                  setError(false);
                  setPassword("");
                }}
              >
                {tr("retryDelivery")}
              </button>
            )}
          {row.lastErrorCode === "DELIVERY_RESULT_UNKNOWN" && (
            <p className="text-status-warning">{tr("unknownDeliveryHelp")}</p>
          )}
        </details>
      ))}
      {query.data && !query.data.items.length && (
        <p className="text-xs text-text-secondary">{tr("noDeliveries")}</p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          className={formStyles.secondary}
          disabled={!cursor || query.isFetching}
          onClick={resetPage}
        >
          {tr("firstPage")}
        </button>
        <button
          type="button"
          className={formStyles.secondary}
          disabled={!query.data?.nextCursor || query.isFetching}
          onClick={() => setCursor(query.data?.nextCursor ?? undefined)}
        >
          {tr("nextPage")}
        </button>
        <button
          type="button"
          className={formStyles.secondary}
          onClick={() => void query.refetch()}
        >
          {t("common.refresh")}
        </button>
      </div>
      <Modal
        open={!!selected}
        busy={busy}
        onClose={() => {
          if (!busy) {
            setSelected(null);
            setPassword("");
          }
        }}
        title={tr("retryDelivery")}
        description={tr("retryDeliveryHelp")}
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void retry();
          }}
        >
          <label className="block space-y-1 text-xs">
            <span>{t("adminSettings.configuration.confirmPassword")}</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              className={formStyles.input}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
            />
          </label>
          {error && (
            <p role="alert" className="text-status-danger text-xs">
              {tr("changedOrForbidden")}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !password}
            className={formStyles.primary}
          >
            {t("common.confirm")}
          </button>
        </form>
      </Modal>
    </section>
  );
}
