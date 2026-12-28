import { useCurrentTime } from "@/shared/lib/time/useCurrentTime";
import { useRequestScope } from "@/shared/lib/state/useRequestScope";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { KeyRound } from "lucide-react";
import type {
  IssuedServiceSftpCredential,
  ServiceSftpView,
} from "@shared/types";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { serviceDate } from "@/entities/service/lib/serviceFormatting";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
export function ServiceSftpPanel({
  id,
  admin = false,
}: {
  id: string;
  admin?: boolean;
}) {
  const now = useCurrentTime();
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const actor = useAuthStore((s) => s.user?.id);
  const sessionVersion = useAuthStore((s) => s.sessionVersion);
  const scope = `${actor}:${sessionVersion}:${id}:${admin}`;
  const activeScope = useRequestScope(scope);
  const endpoint = `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/sftp`;
  const query = useQuery({
    queryKey: ["service-sftp", actor, sessionVersion, id, admin],
    enabled: !!actor,
    queryFn: async ({ signal }) =>
      (await api.get<ServiceSftpView>(endpoint, { signal })).data,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const [label, setLabel] = useState("");
  const [writable, setWritable] = useScopedState(
    [actor, sessionVersion, id],
    false,
  );
  const [secrets, setSecrets] = useScopedState(
    [actor, sessionVersion, id],
    false,
  );
  const [busy, setBusy] = useScopedState([actor, sessionVersion, id], false);
  const [error, setError] = useScopedState([actor, sessionVersion, id], "");
  const [issued, setIssued] =
    useScopedState<IssuedServiceSftpCredential | null>(
      [actor, sessionVersion, id],
      null,
    );

  const issue = async () => {
    const requestScope = scope;
    setBusy(true);
    setError("");
    setIssued(null);
    try {
      const response = await api.post<IssuedServiceSftpCredential>(
        endpoint + "/credentials",
        { label, writable, secrets, ttlMinutes: 15 },
      );
      if (activeScope.current !== requestScope) return;
      setIssued(response.data);
      await query.refetch();
    } catch (e) {
      if (activeScope.current === requestScope) setError(workspaceError(e, t));
    } finally {
      if (activeScope.current === requestScope) setBusy(false);
    }
  };
  const revoke = async (credentialId: string) => {
    setBusy(true);
    setError("");
    try {
      await api.delete(
        endpoint + "/credentials/" + encodeURIComponent(credentialId),
      );
      if (issued?.credential.id === credentialId) setIssued(null);
      await query.refetch();
    } catch (e) {
      setError(workspaceError(e, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <KeyRound size={18} />
        {t("services.sftp.title")}
      </h2>
      <p className="text-sm text-text-secondary">{t("services.sftp.help")}</p>
      {(query.isError || error) && (
        <p role="alert" className="text-status-danger">
          {error || t("services.sftp.loadFailed")}
        </p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.data && !query.data.available && (
        <p className="text-status-warning">
          {t("services.operations.migrationRequired")}
        </p>
      )}
      {query.data?.available && !query.data.enabled && (
        <p className="rounded-xl bg-status-warning/10 p-4 text-status-warning">
          {t("services.sftp.disabled")}
        </p>
      )}
      {query.data?.enabled && (
        <>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">
                {t("services.sftp.address")}
              </dt>
              <dd className="break-all font-mono">
                {query.data.host && query.data.port ? (
                  <PrivateField>{`${query.data.host}:${query.data.port}`}</PrivateField>
                ) : (
                  <span className="font-sans text-text-secondary">
                    {t("services.access.menuDenied")}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">
                {t("services.sftp.fingerprint")}
              </dt>
              <dd className="break-all font-mono">
                {query.data.hostKeyFingerprint}
              </dd>
            </div>
          </dl>
          <label className="block text-sm">
            {t("services.sftp.label")}
            <input
              maxLength={80}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={writable}
              disabled={!query.data.canWrite}
              onChange={(e) => setWritable(e.target.checked)}
            />
            {t("services.sftp.writable")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={secrets}
              disabled={!query.data.canSecrets}
              onChange={(e) => setSecrets(e.target.checked)}
            />
            {t("services.sftp.secrets")}
          </label>
          <button
            type="button"
            onClick={issue}
            disabled={busy || !label.trim()}
            className="rounded-lg bg-primary px-4 py-2 disabled:opacity-40"
          >
            {t("services.sftp.issue")}
          </button>
          {issued && (
            <div className="space-y-3 rounded-xl border border-primary/40 bg-primary/10 p-4">
              <p className="text-sm">{t("services.sftp.showOnce")}</p>
              <label className="block text-xs">
                {t("services.sftp.username")}
                <PrivateField kind="secret">
                  <input
                    readOnly
                    value={issued.username}
                    autoComplete="off"
                    className="mt-1 w-full rounded-lg bg-background p-2 font-mono"
                  />
                </PrivateField>
              </label>
              <label className="block text-xs">
                {t("services.sftp.password")}
                <PrivateField kind="secret">
                  <input
                    readOnly
                    type="password"
                    value={issued.password}
                    autoComplete="new-password"
                    className="mt-1 w-full rounded-lg bg-background p-2 font-mono"
                    onFocus={(e) => e.target.select()}
                  />
                </PrivateField>
              </label>
              <button
                type="button"
                onClick={() => setIssued(null)}
                className="text-sm text-primary"
              >
                {t("services.sftp.dismissSecret")}
              </button>
            </div>
          )}
        </>
      )}
      {!!query.data?.credentials.length && (
        <ul className="divide-y divide-border-subtle">
          {query.data.credentials.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p>{c.label}</p>
                <p className="text-xs text-text-secondary">
                  {t("services.sftp.expires")}:{" "}
                  {serviceDate(c.expiresAt, language)} ·{" "}
                  {t(
                    c.writable
                      ? "services.sftp.readWrite"
                      : "services.sftp.readOnly",
                  )}
                </p>
              </div>
              <button
                type="button"
                className="rounded-lg border border-status-danger/40 px-3 py-2 text-sm text-status-danger disabled:opacity-40"
                disabled={
                  busy || !!c.revokedAt || Date.parse(c.expiresAt) < now
                }
                onClick={() => revoke(c.id)}
              >
                {t(
                  c.revokedAt
                    ? "services.sftp.revoked"
                    : "services.sftp.revoke",
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
