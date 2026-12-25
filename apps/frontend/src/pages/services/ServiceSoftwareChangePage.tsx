import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, useState } from "react";
import {
  Link,
  useParams,
  useSearchParams,
  useNavigate,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import type {
  SoftwareAction,
  SoftwareChangePreview as Preview,
} from "@shared/types";
import { useServiceSoftware } from "@/features/services/software/hooks/useServiceSoftware";
import { softwareApi } from "@/features/services/software/api/softwareApi";
import { SoftwareChangePreview } from "@/features/services/software/components/SoftwareChangePreview";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { softwareError } from "@/features/services/software/lib/softwareError";
import { SoftwareOperationProgress } from "@/features/services/software/components/SoftwareOperationProgress";
import { SoftwareRecoveryPanel } from "@/features/services/software/components/SoftwareRecoveryPanel";
import { SoftwareVersionSelect } from "@/features/services/software/components/SoftwareVersionSelect";
import { ServiceWorkspacePageShell } from "@/features/services/workspace/layout/ServiceWorkspacePageShell";
import { ServiceSettingsShell } from "@/features/services/settings/ServiceSettingsShell";

function SoftwareChangeContent({
  admin = false,
  versionOnly = false,
}: {
  admin?: boolean;
  versionOnly?: boolean;
}) {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const client = useQueryClient();
  const servicePath = `${admin ? "/admin" : ""}/services/${id}`;
  const destination = versionOnly ? "version" : "software";
  const action = (
    versionOnly
      ? "CHANGE"
      : ["CHANGE", "REINSTALL", "RESET", "RESTORE", "ADOPT"].includes(
            params.get("action") ?? "",
          )
        ? params.get("action")
        : "CHANGE"
  ) as SoftwareAction;
  // Catalog links only prefill the form; the existing plan and backup flow remains mandatory.
  const [engine, setEngine] = useState(() => {
    const value = params.get("engine") ?? "";
    return ["fabric", "forge", "neoforge"].includes(value) ? value : "";
  });
  const [eggId, setEggId] = useState("");
  const [gameVersion, setGameVersion] = useState<string | null>(() => {
    const value = params.get("gameVersion") ?? "";
    return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(value) ? value : null;
  });
  const [engineVersion, setEngineVersion] = useState(() => {
    const value = params.get("engineVersion") ?? "";
    return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(value) ? value : "";
  });
  const [startAfter, setStartAfter] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewRevision, setPreviewRevision] = useState("");
  const [previewContext, setPreviewContext] = useState("");

  const [busy, setBusy] = useState(false);
  const query = useServiceSoftware(id, true, admin, busy);
  const [error, setError] = useState("");
  const view = query.data;
  const [expired, setExpired] = useScopedState([preview], false);
  useEffect(() => {
    if (!preview?.expiresAt) return;
    const timeout = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(preview.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [preview, setExpired]);
  const blockedByOperation =
    !!view?.active &&
    (action !== "RESTORE" || view.active.status === "EXECUTING");
  const chosenEngine = engine || view?.identity.engine || "";
  const chosenEgg =
    eggId ||
    view?.eggs.find((egg) => egg.engine === chosenEngine)?.id ||
    view?.egg?.id ||
    "";
  const requestContext = JSON.stringify([
    id,
    admin,
    action,
    params.get("restore"),
    chosenEngine,
    chosenEgg,
    gameVersion ?? view?.identity.gameVersion ?? "",
    engineVersion,
    startAfter,
  ]);
  const usablePreview =
    preview &&
    !expired &&
    view?.expectedUpdatedAt === previewRevision &&
    previewContext === requestContext &&
    !blockedByOperation
      ? preview
      : null;
  const fieldClass =
    "mt-2 w-full rounded-xl border border-border-subtle bg-background px-3 py-3";
  const change = () => {
    setPreview(null);
    setError("");
  };
  const showError = (e: unknown) => {
    return softwareError(e, t);
  };
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        to={`${servicePath}/${destination}`}
        className="text-sm text-primary"
      >
        ←{" "}
        {t(
          versionOnly
            ? "services.minecraftTools.versionTitle"
            : "services.software.title",
        )}
      </Link>
      <h1 className="text-3xl font-bold">
        {t(`services.software.actions.${action}`)}
      </h1>
      {query.isPending && <p>{t("common.loading")}</p>}
      {query.isError && <p role="alert">{getApiErrorMessage(query.error)}</p>}
      {view && (
        <>
          {view.active && <SoftwareOperationProgress operation={view.active} />}
          <SoftwareRecoveryPanel view={view} admin={admin} />
          <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-6">
            <p className="text-sm text-text-secondary">
              {t(`services.software.actionHelp.${action}`)}
            </p>
            {action !== "RESTORE" && (
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm">
                  {t("services.software.fields.engine")}
                  <select
                    className={fieldClass}
                    value={chosenEngine}
                    disabled={busy}
                    onChange={(e) => {
                      setEngine(e.target.value);
                      setEggId(
                        view.eggs.find((egg) => egg.engine === e.target.value)
                          ?.id ?? "",
                      );
                      setEngineVersion("");
                      change();
                    }}
                  >
                    {view.engines.map((e) => (
                      <option
                        key={e.id}
                        value={e.id}
                        disabled={!e.available && action !== "ADOPT"}
                      >
                        {e.name}
                        {!e.available && action !== "ADOPT"
                          ? ` — ${t("services.software.unavailable")}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  {t("services.software.fields.egg")}
                  <select
                    className={fieldClass}
                    value={chosenEgg}
                    disabled={busy || action === "ADOPT"}
                    onChange={(e) => {
                      setEggId(e.target.value);
                      change();
                    }}
                  >
                    {view.eggs
                      .filter((e) => !chosenEngine || e.engine === chosenEngine)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} · {e.version}
                        </option>
                      ))}
                  </select>
                </label>
                {view.identity.family === "minecraft" && action !== "ADOPT" && (
                  <>
                    <div className="text-sm">
                      <span>{t("services.software.fields.gameVersion")}</span>
                      <SoftwareVersionSelect
                        id={id}
                        engine={chosenEngine}
                        admin={admin}
                        className={fieldClass}
                        value={gameVersion ?? view.identity.gameVersion ?? ""}
                        disabled={busy}
                        onChange={(value) => {
                          setGameVersion(value);
                          change();
                        }}
                      />
                    </div>
                    <label className="text-sm">
                      {t("services.software.fields.engineVersion")}
                      <input
                        className={fieldClass}
                        value={engineVersion}
                        disabled={busy}
                        placeholder={t("services.software.latestStable")}
                        maxLength={80}
                        onChange={(e) => {
                          setEngineVersion(e.target.value);
                          change();
                        }}
                      />
                    </label>
                  </>
                )}
              </div>
            )}
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={startAfter}
                disabled={busy || action === "ADOPT"}
                onChange={(e) => {
                  setStartAfter(e.target.checked);
                  change();
                }}
              />
              {t("services.software.startAfter")}
            </label>
            <button
              type="button"
              disabled={
                busy ||
                !view.canManage ||
                (action === "RESET" && view.canReset === false) ||
                !view.agentReady ||
                blockedByOperation
              }
              className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  setPreviewRevision(view.expectedUpdatedAt);
                  setPreviewContext(requestContext);
                  setPreview(null);
                  setPreview(
                    await softwareApi.preview(
                      id,
                      {
                        expectedUpdatedAt: view.expectedUpdatedAt,
                        action,
                        target: {
                          eggId: chosenEgg,
                          engine: chosenEngine,
                          management: action === "ADOPT" ? "CUSTOM" : "MANAGED",
                          ...(view.identity.family === "minecraft"
                            ? {
                                gameVersion:
                                  gameVersion ??
                                  view.identity.gameVersion ??
                                  "",
                                ...(engineVersion ? { engineVersion } : {}),
                              }
                            : {}),
                        },
                        startAfter,
                        ...(params.get("restore")
                          ? { restoreOperationId: params.get("restore")! }
                          : {}),
                      },
                      admin,
                    ),
                  );
                } catch (e) {
                  setError(showError(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? t("common.loading") : t("services.software.preview")}
            </button>
          </section>
          {usablePreview && (
            <>
              <SoftwareChangePreview preview={usablePreview} />
              <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6">
                {action === "RESET" && (
                  <label className="block text-sm text-red-200">
                    {t("services.software.confirmReset", {
                      name: view.serviceName,
                    })}
                    <input
                      className={fieldClass}
                      value={confirmation}
                      autoComplete="off"
                      onChange={(e) => setConfirmation(e.target.value)}
                    />
                  </label>
                )}
                <button
                  type="button"
                  disabled={
                    busy ||
                    blockedByOperation ||
                    !view.canManage ||
                    !view.agentReady ||
                    (action === "RESET" && confirmation !== view.serviceName)
                  }
                  className={`rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-40 ${action === "RESET" ? "bg-red-600" : "bg-primary"}`}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      const confirmedName =
                        action === "RESET" ? confirmation : view.serviceName;
                      if (admin)
                        await softwareApi.apply(
                          id,
                          usablePreview.id,
                          confirmedName,
                          true,
                          action === "RESET",
                        );
                      else
                        await softwareApi.apply(
                          id,
                          usablePreview.id,
                          confirmedName,
                        );
                      await Promise.all(
                        [
                          "service-software",
                          "user-service",
                          "user-services",
                          "service-installation-readiness",
                          "service-runtime",
                          "service-network",
                        ].map((key) =>
                          client.invalidateQueries({ queryKey: [key] }),
                        ),
                      );
                      navigate(`${servicePath}/${destination}`);
                    } catch (e) {
                      setError(showError(e));
                      void client.invalidateQueries({
                        queryKey: ["service-software", id],
                      });
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy
                    ? t("services.software.executing")
                    : t("services.software.apply")}
                </button>
                <p className="text-xs text-text-secondary">
                  {t("services.software.executionHelp")}
                </p>
              </section>
            </>
          )}
        </>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/30 p-4 text-sm text-red-200"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function ServiceSoftwareChangePage({
  admin = false,
  versionOnly = false,
}: {
  admin?: boolean;
  versionOnly?: boolean;
}) {
  const { id = "" } = useParams();
  if (versionOnly && !admin)
    return (
      <ServiceWorkspacePageShell id={id} section="software">
        <SoftwareChangeContent versionOnly />
      </ServiceWorkspacePageShell>
    );
  return admin ? (
    <SoftwareChangeContent admin versionOnly={versionOnly} />
  ) : (
    <ServiceSettingsShell id={id} section="software">
      <SoftwareChangeContent />
    </ServiceSettingsShell>
  );
}
