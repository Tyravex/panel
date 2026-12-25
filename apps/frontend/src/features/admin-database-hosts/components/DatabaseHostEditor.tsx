import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Database } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  adminDatabaseHostsApi,
  databaseHostsPath,
} from "../api/adminDatabaseHostsApi";
import { emptyHostForm, hostEditForm, type HostForm } from "../model/host-form";
import { databaseHostErrorKey } from "../model/host-error";
import { DatabaseHostForm } from "./DatabaseHostForm";

export function DatabaseHostEditor({ id }: { id?: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<{ form: HostForm; count: number } | null>(
    id ? null : { form: emptyHostForm(), count: 0 },
  );
  const [error, setError] = useState("");
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void adminDatabaseHostsApi
      .details(id, controller.signal)
      .then((host) => {
        if (!controller.signal.aborted)
          setState({ form: hostEditForm(host), count: host.databaseCount });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(t(databaseHostErrorKey(error)));
      });
    return () => controller.abort();
  }, [id, t]);
  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <Link
          className="inline-flex items-center gap-2 text-xs text-text-secondary hover:text-primary"
          to={databaseHostsPath}
        >
          <ArrowLeft size={14} />
          {t("serviceDatabases.adminHosts.back")}
        </Link>
        <div className="space-y-1.5">
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Database size={22} className="text-primary" />
            {t(id ? "serviceDatabases.editHost" : "serviceDatabases.addHost")}
            {id && state ? (
              <span className="font-normal text-text-secondary">
                · {state.form.name}
              </span>
            ) : null}
          </h1>
          <p className="text-sm text-text-secondary">
            {t("serviceDatabases.adminHosts.editorHelp")}
          </p>
        </div>
      </header>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-500/25 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      ) : state ? (
        <DatabaseHostForm
          key={id ?? "new"}
          initial={state.form}
          id={id}
          databaseCount={state.count}
        />
      ) : (
        <p role="status" className="py-8 text-sm text-text-secondary">
          {t("serviceDatabases.workspace.loading")}
        </p>
      )}
    </div>
  );
}
