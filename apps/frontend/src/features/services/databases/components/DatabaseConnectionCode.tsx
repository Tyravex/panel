import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ServiceDatabaseSummary } from "@shared/types";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { databaseButton } from "./DatabaseCatalog";

export function DatabaseConnectionCode({
  database,
  credential,
}: {
  database: ServiceDatabaseSummary;
  credential: { username: string; password: string };
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const scheme =
    database.engine === "mongodb"
      ? "mongodb"
      : database.engine === "postgresql"
        ? "postgresql"
        : "mysql";
  const uri = `${scheme}://${encodeURIComponent(credential.username)}:${encodeURIComponent(credential.password)}@${database.hostname.includes(":") ? `[${database.hostname}]` : database.hostname}:${database.port}/${database.databaseName}${database.engine === "mongodb" ? `?authSource=${database.databaseName}${database.tls ? "&tls=true" : ""}` : database.engine === "postgresql" && database.tls ? "?sslmode=verify-full" : ""}`;
  const environment = `${database.engine === "mongodb" ? "MONGO_URI" : "DATABASE_URL"}=${JSON.stringify(uri)}`;
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className="space-y-2 border-t border-border-subtle pt-2">
      <p className="break-all font-mono text-xs">
        <PrivateValue kind="secret" value={uri} />
      </p>
      <pre className="whitespace-pre-wrap break-all rounded-lg bg-background p-2 text-[11px]">
        <PrivateValue kind="secret" value={environment} />
      </pre>
      <div className="flex gap-2">
        <button className={databaseButton} onClick={() => void copy(uri)}>
          {t("serviceDatabases.workspace.copyUri")}
        </button>
        <button
          className={databaseButton}
          onClick={() => void copy(environment)}
        >
          {t("serviceDatabases.workspace.copyEnv")}
        </button>
      </div>
      {copied && (
        <p role="status" className="text-xs text-emerald-400">
          {t("serviceDatabases.workspace.copied")}
        </p>
      )}
      {failed && (
        <p role="alert" className="text-xs text-red-300">
          {t("serviceDatabases.workspace.copyFailed")}
        </p>
      )}
    </div>
  );
}
