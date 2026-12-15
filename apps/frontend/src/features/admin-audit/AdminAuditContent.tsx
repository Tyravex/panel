import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ClipboardList, Download, RefreshCw } from "lucide-react";
import { SurfaceCard } from "@/shared/ui/surface/SurfaceCard";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useAdminAudit } from "./hooks/useAdminAudit";
import { AuditFilters } from "./components/AuditFilters";
import { AuditEntries } from "./components/AuditEntries";
import { AuditDetailsPanel } from "./components/AuditDetailsPanel";
import { AuditPagination } from "./components/AuditPagination";
import { AuditRetention } from "./components/AuditRetention";
import { adminAuditApi } from "./api/adminAudit.api";

export function AdminAuditContent({
  permissions,
  sessionKey,
}: {
  permissions: readonly string[];
  sessionKey: string;
}) {
  const { t } = useTranslation();
  const audit = useAdminAudit(sessionKey);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const blob = await adminAuditApi.export(audit.filters);
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = `tyravex-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
            <ClipboardList className="text-primary" size={28} />
            {t("adminAudit.title")}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {t("adminAudit.description")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <InfoTip label={t("adminAudit.exportHelpLabel")}>
            {t("adminAudit.exportHelp")}
          </InfoTip>
          <button
            type="button"
            onClick={() => void exportCsv()}
            disabled={
              exporting || audit.loading || !audit.data?.total || audit.error
            }
            className="flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-sm disabled:opacity-40"
          >
            <Download size={16} />
            {t(exporting ? "adminAudit.exporting" : "adminAudit.export")}
          </button>
          <button
            type="button"
            onClick={audit.refresh}
            disabled={audit.loading}
            className="flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-sm disabled:opacity-40"
          >
            <RefreshCw
              size={16}
              className={audit.loading ? "animate-spin" : ""}
            />
            {t("common.refresh")}
          </button>
        </div>
      </header>
      <AuditFilters
        filters={audit.filters}
        apply={audit.apply}
        clear={audit.clear}
      />
      {exportError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
        >
          {t("adminAudit.exportError")}
        </p>
      )}
      <SurfaceCard aria-busy={audit.loading}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {t("adminAudit.activityHistory")}
          </h2>
          <span className="text-sm text-text-secondary">
            {t("adminAudit.entriesCount", { count: audit.data?.total ?? 0 })}
          </span>
        </div>
        {audit.loading ? (
          <div role="status" className="space-y-3 py-5">
            <p className="text-center text-sm text-text-secondary">
              {t("adminAudit.loading")}
            </p>
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-xl bg-white/5"
              />
            ))}
          </div>
        ) : audit.error ? (
          <p
            role="alert"
            className="rounded-xl bg-rose-500/10 p-4 text-rose-300"
          >
            {t("adminAudit.loadError")}
          </p>
        ) : audit.data?.items.length ? (
          <AuditEntries
            items={audit.data.items}
            permissions={permissions}
            onSelect={audit.setSelected}
          />
        ) : (
          <div className="py-12 text-center text-text-secondary">
            <ClipboardList className="mx-auto mb-3 opacity-40" size={36} />
            <p>{t("adminAudit.empty")}</p>
          </div>
        )}
        {!audit.error && audit.data && (
          <AuditPagination
            data={audit.data}
            busy={audit.loading}
            goTo={audit.goTo}
            setLimit={(limit) => audit.apply({ ...audit.filters, limit })}
          />
        )}
      </SurfaceCard>
      {permissions.includes("settings:read") && (
        <AuditRetention canManage={permissions.includes("settings:manage")} />
      )}
      <AuditDetailsPanel
        entry={audit.selected}
        permissions={permissions}
        onClose={() => audit.setSelected(null)}
      />
    </div>
  );
}
