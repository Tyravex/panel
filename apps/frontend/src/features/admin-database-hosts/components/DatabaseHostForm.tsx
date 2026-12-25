import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Save } from "lucide-react";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { formStyles } from "@/shared/ui/form/styles";
import { toast } from "@/shared/ui/toast";
import {
  adminDatabaseHostsApi,
  databaseHostsPath,
} from "../api/adminDatabaseHostsApi";
import { hostInput, type HostForm } from "../model/host-form";
import { databaseHostErrorKey } from "../model/host-error";
import { DatabaseHostFields } from "./DatabaseHostFields";
import { DatabaseHostSecurity } from "./DatabaseHostSecurity";
import { DatabaseHostSummary } from "./DatabaseHostSummary";
export function DatabaseHostForm({
  initial,
  id,
  databaseCount = 0,
}: {
  initial: HostForm;
  id?: string;
  databaseCount?: number;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [form, setForm] = useState(initial),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const unsaved = useUnsavedChanges(dirty);
  const identityLocked = !!id && databaseCount > 0;
  const set = <K extends keyof HostForm>(key: K, value: HostForm[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      await adminDatabaseHostsApi.save(hostInput(form), id);
      if (!mounted.current) return;
      unsaved.markSaved();
      toast.success(t("serviceDatabases.adminHosts.saved"));
      navigate(databaseHostsPath);
    } catch (error) {
      if (mounted.current) setError(t(databaseHostErrorKey(error)));
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      <fieldset
        disabled={saving}
        className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]"
      >
        <div className="min-w-0 space-y-4">
          <DatabaseHostFields
            form={form}
            set={set}
            setForm={setForm}
            id={id}
            identityLocked={identityLocked}
          />
          <DatabaseHostSecurity
            form={form}
            set={set}
            databaseCount={databaseCount}
          />
        </div>
        <DatabaseHostSummary form={form} databaseCount={databaseCount} />
      </fieldset>
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-3 shadow-lg">
        <span className="text-xs text-text-secondary">
          {t(`serviceDatabases.adminHosts.${dirty ? "unsaved" : "noChanges"}`)}
        </span>
        <div className="flex gap-2">
          <Link className={formStyles.secondary} to={databaseHostsPath}>
            {t("serviceMembers.cancel")}
          </Link>
          <button
            className={formStyles.primary}
            disabled={saving || (!!id && !dirty)}
          >
            <Save size={15} />
            {t(saving ? "common.saving" : "serviceDatabases.saveHost")}
          </button>
        </div>
      </div>
    </form>
  );
}
