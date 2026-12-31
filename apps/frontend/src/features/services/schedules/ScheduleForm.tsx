import { TimezoneSelect } from "@/shared/ui/timezone-select/TimezoneSelect";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import {
  schedulesApi,
  type ServiceSchedule,
  type ScheduleDraft,
} from "./schedulesApi";
import { localDateTime, scheduleDateToUtc } from "./scheduleDates";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { useInstanceDefaults } from "@/shared/config/instanceDefaults";

export function ScheduleForm({
  serviceId,
  previous,
  rustWipeAvailable = false,
  onSaved,
  onCancel,
}: {
  serviceId: string;
  previous?: ServiceSchedule;
  rustWipeAvailable?: boolean;
  onSaved: () => Promise<unknown>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const defaults = useInstanceDefaults();
  const tr = (key: string) => t(`services.schedules.${key}`);
  const [initial] = useState<ScheduleDraft>(() =>
    previous
      ? {
          name: previous.name,
          action: previous.action,
          cadence: previous.cadence,
          timezone: previous.timezone,
          at: previous.at,
          time: previous.time,
          days: previous.days,
          stopForBackup: previous.stopForBackup,
          resumeAfterBackup: previous.resumeAfterBackup,
          enabled: previous.enabled,
        }
      : {
          name: "",
          action: "RESTART",
          cadence: "DAILY",
          timezone: defaults.timeZone,
          at: null,
          time: "04:00",
          days: [1, 2, 3, 4, 5],
          stopForBackup: false,
          resumeAfterBackup: false,
          enabled: true,
        },
  );
  const [draft, setDraft] = useState(initial);
  const [date, setDate] = useState(() =>
    initial.at ? localDateTime(new Date(initial.at), initial.timezone) : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const guard = useUnsavedChanges(
    JSON.stringify(draft) !== JSON.stringify(initial) ||
      date !==
        (initial.at
          ? localDateTime(new Date(initial.at), initial.timezone)
          : ""),
  );
  const set = (patch: Partial<ScheduleDraft>) =>
    setDraft((previous) => ({ ...previous, ...patch }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    // Keep consent enforcement explicit even when submission bypasses native form validation.
    if (
      draft.enabled &&
      draft.action.startsWith("RUST_WIPE_") &&
      !draft.wipeConfirmed
    ) {
      setError(t("services.live.errors.RUST_WIPE_CONFIRMATION_REQUIRED"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const value = {
        ...draft,
        at:
          draft.cadence === "ONCE"
            ? scheduleDateToUtc(date, draft.timezone)
            : null,
        time: draft.cadence === "ONCE" ? null : draft.time,
        days: draft.cadence === "WEEKLY" ? draft.days : [],
      };
      await schedulesApi.save(serviceId, value, previous);
      guard.markSaved();
      await onSaved();
    } catch (reason) {
      setError(workspaceError(reason, t));
    } finally {
      setBusy(false);
    }
  }
  const input =
    "w-full rounded-xl border border-border-subtle bg-surface p-3 text-sm";
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-5 rounded-2xl border border-primary/30 bg-surface p-5"
    >
      <h3 className="text-lg font-semibold">
        {tr(previous ? "edit" : "create")}
      </h3>
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      <fieldset disabled={busy} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-2">
            <span className="text-sm">{tr("name")}</span>
            <input
              required
              maxLength={100}
              className={input}
              value={draft.name}
              onChange={(event) => set({ name: event.target.value })}
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm">{tr("action")}</span>
            <select
              className={input}
              value={draft.action}
              onChange={(event) =>
                set({
                  action: event.target.value as ScheduleDraft["action"],
                  stopForBackup: event.target.value.startsWith("RUST_WIPE_"),
                  wipeConfirmed: false,
                  resumeAfterBackup: false,
                })
              }
            >
              {[
                "RESTART",
                "STOP",
                "BACKUP",
                ...(rustWipeAvailable
                  ? ["RUST_WIPE_MAP", "RUST_WIPE_ALL"]
                  : []),
              ].map((action) => (
                <option key={action} value={action}>
                  {tr(`actions.${action}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2">
            <span className="text-sm">{tr("cadence")}</span>
            <select
              className={input}
              value={draft.cadence}
              onChange={(event) =>
                set({
                  cadence: event.target.value as ScheduleDraft["cadence"],
                  time: draft.time ?? "04:00",
                })
              }
            >
              {(["ONCE", "DAILY", "WEEKLY"] as const).map((cadence) => (
                <option key={cadence} value={cadence}>
                  {tr(`cadences.${cadence}`)}
                </option>
              ))}
            </select>
          </label>
          <TimezoneSelect
            value={draft.timezone}
            onChange={(timezone) => set({ timezone })}
          />
          {draft.cadence === "ONCE" ? (
            <label className="space-y-2">
              <span className="text-sm">{tr("date")}</span>
              <input
                required
                type="datetime-local"
                className={input}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
          ) : (
            <label className="space-y-2">
              <span className="text-sm">{tr("time")}</span>
              <input
                required
                type="time"
                className={input}
                value={draft.time ?? "04:00"}
                onChange={(event) => set({ time: event.target.value })}
              />
            </label>
          )}
        </div>
        {draft.cadence === "WEEKLY" && (
          <div className="flex flex-wrap gap-3">
            {[1, 2, 3, 4, 5, 6, 0].map((day) => (
              <label
                key={day}
                className="flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={draft.days.includes(day)}
                  onChange={(event) =>
                    set({
                      days: event.target.checked
                        ? [...draft.days, day]
                        : draft.days.filter((value) => value !== day),
                    })
                  }
                />
                {tr(`days.${day}`)}
              </label>
            ))}
          </div>
        )}
        {(draft.action === "BACKUP" ||
          draft.action.startsWith("RUST_WIPE_")) && (
          <div className="space-y-3 rounded-xl border border-border-subtle p-4">
            <p className="text-sm text-text-secondary">{tr("backupNote")}</p>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={draft.action.startsWith("RUST_WIPE_")}
                checked={draft.stopForBackup}
                onChange={(event) =>
                  set({
                    stopForBackup: event.target.checked,
                    ...(!event.target.checked
                      ? { resumeAfterBackup: false }
                      : {}),
                  })
                }
              />
              {tr("stopForBackup")}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={!draft.stopForBackup}
                checked={draft.resumeAfterBackup}
                onChange={(event) =>
                  set({ resumeAfterBackup: event.target.checked })
                }
              />
              {tr("resumeAfterBackup")}
            </label>
          </div>
        )}
        {draft.action.startsWith("RUST_WIPE_") && (
          <label className="flex items-start gap-2 rounded-xl border border-amber-400/30 p-4 text-sm text-amber-200">
            <input
              type="checkbox"
              required={draft.enabled}
              checked={draft.wipeConfirmed ?? false}
              onChange={(event) => set({ wipeConfirmed: event.target.checked })}
            />
            <span>{tr("rustWipeConsent")}</span>
          </label>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => set({ enabled: event.target.checked })}
          />
          {tr("enabled")}
        </label>
        <p className="text-xs leading-5 text-text-secondary">
          {tr("timezoneNote")}
        </p>
        <div className="flex gap-3">
          <button
            disabled={busy}
            className="rounded-xl bg-primary px-4 py-2 text-white"
          >
            {busy ? t("common.loading") : t("common.save")}
          </button>
          <button
            type="button"
            className="rounded-xl border border-border-subtle px-4 py-2"
            onClick={() => guard.requestAction(onCancel)}
          >
            {t("common.cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
