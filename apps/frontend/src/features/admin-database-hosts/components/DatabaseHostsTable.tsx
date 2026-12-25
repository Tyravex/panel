import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Database,
  Pencil,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceDatabaseHostSummary } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { formStyles } from "@/shared/ui/form/styles";
import type { HostConnectionCheck } from "../hooks/useDatabaseHosts";
import { databaseHostsPath } from "../api/adminDatabaseHostsApi";
import { engineLabel } from "../model/host-form";

export function DatabaseHostsTable({
  hosts,
  checks,
  busyId,
  testingId,
  onTest,
  onRemove,
}: {
  hosts: ServiceDatabaseHostSummary[];
  checks: Record<string, HostConnectionCheck>;
  busyId?: string;
  testingId?: string;
  onTest(id: string): void;
  onRemove(host: ServiceDatabaseHostSummary): void;
}) {
  const { t } = useTranslation();
  const iconButton = `${formStyles.secondary} px-2.5`;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border-subtle bg-background/30 text-xs text-text-secondary">
          <tr>
            {[
              "name",
              "engine",
              "hostname",
              "adminHosts.capacity",
              "adminHosts.availability",
              "adminHosts.connection",
              "adminHosts.actions",
            ].map((key) => (
              <th
                key={key}
                scope="col"
                className={`px-4 py-3 font-medium ${key.endsWith("actions") ? "text-right" : ""}`}
              >
                {t(`serviceDatabases.${key}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle/70">
          {hosts.map((host) => {
            const check = checks[host.id];
            const testing = testingId === host.id;
            return (
              <tr key={host.id} className="hover:bg-primary/5">
                <td className="px-4 py-3">
                  <Link
                    to={`${databaseHostsPath}/${host.id}/edit`}
                    className="inline-flex items-center gap-2 font-medium hover:text-primary"
                  >
                    <span className="rounded-lg bg-primary/10 p-2 text-primary">
                      <Database size={16} />
                    </span>
                    {host.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-xs">
                  {engineLabel(host.engine)}
                </td>
                <td className="px-4 py-3">
                  <div className="space-y-1">
                    <code className="text-xs">
                      <PrivateValue
                        value={`${host.hostname.includes(":") ? `[${host.hostname}]` : host.hostname}:${host.port}`}
                      />
                    </code>
                    <span
                      className={`flex items-center gap-1 text-[11px] ${host.tls ? "text-emerald-400" : "text-text-secondary"}`}
                    >
                      {host.tls ? (
                        <ShieldCheck size={12} />
                      ) : (
                        <ShieldOff size={12} />
                      )}
                      {t(
                        `serviceDatabases.adminHosts.${host.tls ? "tlsOn" : "tlsOff"}`,
                      )}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="text-xs tabular-nums">
                    {host.databaseCount}{" "}
                    <span className="text-text-secondary">
                      / {host.maxDatabases}
                    </span>
                  </span>
                  <div
                    aria-hidden="true"
                    className="mt-1.5 h-1 w-20 overflow-hidden rounded-full bg-background"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.min(100, (host.databaseCount / Math.max(1, host.maxDatabases)) * 100)}%`,
                      }}
                    />
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] ${host.enabled ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400" : "border-red-500/25 bg-red-500/10 text-red-300"}`}
                  >
                    {t(
                      `serviceDatabases.${host.enabled ? "enabled" : "disabled"}`,
                    )}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="space-y-1 text-xs" role="status">
                    {testing ? (
                      <span className="inline-flex items-center gap-1.5 text-primary">
                        <RefreshCw
                          size={13}
                          className="animate-spin motion-reduce:animate-none"
                        />
                        {t("serviceDatabases.adminHosts.testing")}
                      </span>
                    ) : check ? (
                      <span
                        className={`inline-flex items-center gap-1.5 ${check.state === "passed" ? "text-emerald-400" : "text-red-300"}`}
                      >
                        {check.state === "passed" ? (
                          <CheckCircle2 size={13} />
                        ) : (
                          <XCircle size={13} />
                        )}{" "}
                        {t(`serviceDatabases.adminHosts.${check.state}`)}
                      </span>
                    ) : (
                      <span className="text-text-secondary">
                        {t("serviceDatabases.adminHosts.notTested")}
                      </span>
                    )}
                    {check && !testing && (
                      <time
                        dateTime={check.at}
                        className="block text-[10px] text-text-secondary"
                      >
                        {new Date(check.at).toLocaleTimeString()}
                      </time>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    <Link
                      aria-label={t("serviceDatabases.adminHosts.editNamed", {
                        name: host.name,
                      })}
                      title={t("serviceDatabases.editHost")}
                      className={iconButton}
                      to={`${databaseHostsPath}/${host.id}/edit`}
                    >
                      <Pencil size={14} />
                    </Link>
                    <button
                      type="button"
                      className={iconButton}
                      disabled={!!busyId}
                      aria-label={t("serviceDatabases.adminHosts.testNamed", {
                        name: host.name,
                      })}
                      title={t("serviceDatabases.test")}
                      onClick={() => onTest(host.id)}
                    >
                      <PlugZap size={14} />
                    </button>
                    <button
                      type="button"
                      className={`${iconButton} text-red-300`}
                      disabled={!!busyId || host.databaseCount > 0}
                      title={t(
                        host.databaseCount
                          ? "serviceDatabases.adminHosts.inUseHelp"
                          : "serviceDatabases.delete",
                      )}
                      aria-label={t("serviceDatabases.adminHosts.deleteNamed", {
                        name: host.name,
                      })}
                      onClick={() => onRemove(host)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
