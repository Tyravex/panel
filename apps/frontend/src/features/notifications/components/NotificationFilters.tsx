import { useTranslation } from "react-i18next";
import type { NotificationFiltersValue } from "../lib/notificationEntries";
import { NOTIFICATION_CATEGORIES } from "@shared/types";
export function NotificationFilters({
  value,
  onChange,
  dates = false,
  search = true,
}: {
  value: NotificationFiltersValue;
  onChange: (value: NotificationFiltersValue) => void;
  dates?: boolean;
  search?: boolean;
}) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const style =
    "min-w-0 rounded-lg border border-border-subtle bg-background px-3 py-2 text-xs text-text-primary";
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <select
        aria-label={tr("filterStatus")}
        value={value.status}
        onChange={(event) => onChange({ ...value, status: event.target.value })}
        className={style}
      >
        {[
          "all",
          "unread",
          "important",
          "critical",
          "error",
          "warning",
          "success",
          "info",
        ].map((status) => (
          <option key={status} value={status}>
            {tr(`filter_${status}`)}
          </option>
        ))}
      </select>
      <input
        type="search"
        aria-label={tr("filterService")}
        placeholder={tr("filterService")}
        value={value.serviceId}
        onChange={(event) =>
          onChange({ ...value, serviceId: event.target.value.trim() })
        }
        className={style}
      />
      <select
        aria-label={tr("center.categoryFilter")}
        value={value.category ?? ""}
        onChange={(event) =>
          onChange({ ...value, category: event.target.value })
        }
        className={style}
      >
        <option value="">{tr("center.allCategories")}</option>
        {NOTIFICATION_CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {tr(`center.category.${category}`)}
          </option>
        ))}
      </select>
      <select
        aria-label={tr("center.resourceFilter")}
        value={value.resourceType ?? ""}
        onChange={(event) =>
          onChange({ ...value, resourceType: event.target.value })
        }
        className={style}
      >
        <option value="">{tr("center.allResources")}</option>
        {["SERVICE", "NODE", "ACCOUNT", "SYSTEM", "PANEL_BACKUP", "MAIL"].map(
          (resource) => (
            <option key={resource} value={resource}>
              {tr(`center.resource.${resource}`)}
            </option>
          ),
        )}
      </select>
      {search && (
        <input
          type="search"
          aria-label={tr("search")}
          placeholder={tr("search")}
          value={value.q}
          onChange={(event) => onChange({ ...value, q: event.target.value })}
          className={`${style} sm:col-span-2`}
        />
      )}
      {dates && (
        <>
          <label className="space-y-1 text-xs text-text-secondary">
            <span className="block">{tr("center.from")}</span>
            <input
              type="date"
              aria-label={tr("center.from")}
              value={value.from ?? ""}
              max={value.to || undefined}
              onChange={(event) =>
                onChange({ ...value, from: event.target.value })
              }
              className={`${style} w-full`}
            />
          </label>
          <label className="space-y-1 text-xs text-text-secondary">
            <span className="block">{tr("center.to")}</span>
            <input
              type="date"
              aria-label={tr("center.to")}
              value={value.to ?? ""}
              min={value.from || undefined}
              onChange={(event) =>
                onChange({ ...value, to: event.target.value })
              }
              className={`${style} w-full`}
            />
          </label>
        </>
      )}
    </div>
  );
}
