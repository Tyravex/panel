import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AUDIT_ACTIONS, AUDIT_MODULE_TARGETS, type AuditFilters as Filters } from "@shared/types";
import { dateBoundary, localDate } from "../lib/auditPresentation";
import { SurfaceCard } from "@/shared/ui/surface/SurfaceCard";

const control =
  "w-full rounded-xl border border-border-subtle bg-background px-3 py-2.5 text-sm";
export function AuditFilters({
  filters,
  apply,
  clear,
}: {
  filters: Filters;
  apply: (value: Filters) => void;
  clear: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(filters);
  const [from, setFrom] = useState(localDate(filters.from ?? ""));
  const [to, setTo] = useState(
    filters.to && !Number.isNaN(Date.parse(filters.to))
      ? localDate(new Date(Date.parse(filters.to) - 1).toISOString())
      : "",
  );
  useEffect(() => {
    setDraft(filters);
    setFrom(localDate(filters.from ?? ""));
    setTo(
      filters.to && !Number.isNaN(Date.parse(filters.to))
        ? localDate(new Date(Date.parse(filters.to) - 1).toISOString())
        : "",
    );
  }, [filters]);
  const set = (key: keyof Filters, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    apply({ ...draft, from: dateBoundary(from), to: dateBoundary(to, true) });
  };
  const preset = (days: number) => {
    const today = new Date(),
      start = new Date();
    start.setDate(start.getDate() - days + 1);
    setFrom(localDate(start.toISOString()));
    setTo(localDate(today.toISOString()));
  };
  return (
    <SurfaceCard>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-2 text-sm">
            <span>{t("adminAudit.actorSearch")}</span>
            <input
              className={control}
              value={draft.actorQuery ?? draft.actorId ?? ""}
              onChange={(event) => {
                set("actorId", "");
                set("actorQuery", event.target.value);
              }}
              maxLength={100}
              placeholder={t("adminAudit.actorPlaceholder")}
            />
          </label>
          <label className="space-y-2 text-sm">
            <span>{t("adminAudit.module")}</span>
            <select
              className={control}
              value={draft.module ?? ""}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  module: event.target.value,
                  action: "",
                }))
              }
            >
              <option value="">{t("adminAudit.allModules")}</option>
              {Object.keys(AUDIT_MODULE_TARGETS).map((key) => (
                <option key={key} value={key}>
                  {t(`adminAudit.modules.${key}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm">
            <span>{t("adminAudit.action")}</span>
            <select
              className={control}
              value={draft.action ?? ""}
              onChange={(event) => set("action", event.target.value)}
            >
              <option value="">{t("adminAudit.allActions")}</option>
              {draft.action &&
                !AUDIT_ACTIONS.some((item) => item.action === draft.action) && (
                  <option value={draft.action}>{draft.action}</option>
                )}
              {AUDIT_ACTIONS.filter(
                (item) => !draft.module || item.module === draft.module,
              ).map((item) => (
                <option key={item.action} value={item.action}>
                  {t(`adminAudit.actions.${item.action}`, {
                    defaultValue: item.action,
                  })}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm">
            <span>{t("adminAudit.objectSearch")}</span>
            <input
              className={control}
              value={draft.targetId ?? ""}
              onChange={(event) => set("targetId", event.target.value)}
              maxLength={128}
              placeholder={t("adminAudit.objectPlaceholder")}
            />
          </label>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-2 text-sm">
            <span>{t("adminAudit.from")}</span>
            <input
              aria-label={t("adminAudit.from")}
              type="date"
              className={control}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              max={to || undefined}
            />
          </label>
          <label className="space-y-2 text-sm">
            <span>{t("adminAudit.to")}</span>
            <input
              aria-label={t("adminAudit.to")}
              type="date"
              className={control}
              value={to}
              onChange={(event) => setTo(event.target.value)}
              min={from || undefined}
            />
          </label>
          {[1, 7, 30].map((days) => (
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-2 text-xs hover:bg-white/5"
              key={days}
              onClick={() => preset(days)}
            >
              {t(days === 1 ? "adminAudit.today" : "adminAudit.lastDays", {
                count: days,
              })}
            </button>
          ))}
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={clear}
              className="rounded-xl border border-border-subtle px-4 py-2.5 text-sm"
            >
              {t("adminAudit.clearFilters")}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white"
            >
              {t("adminAudit.apply")}
            </button>
          </div>
        </div>
        <p className="text-xs text-text-secondary">
          {t("adminAudit.filterHelp", {
            zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          })}
        </p>
      </form>
    </SurfaceCard>
  );
}
