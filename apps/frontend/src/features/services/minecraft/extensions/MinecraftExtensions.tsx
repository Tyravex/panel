import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Package, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  minecraftExtensionSupport,
  type MinecraftExtensionKind,
  type MinecraftExtensionPlan,
  type MinecraftExtensionSearchHit,
} from "@shared/types";
import { MinecraftActionFeedback } from "../tools/components/MinecraftActionFeedback";
import { MinecraftOperationConfirm } from "../tools/components/MinecraftOperationConfirm";
import { minecraftExtensionsApi } from "./api/minecraftExtensionsApi";
import { ExtensionCatalog } from "./components/ExtensionCatalog";
import { ExtensionVersionsDialog } from "./components/ExtensionVersionsDialog";
import { InstalledExtensions } from "./components/InstalledExtensions";
import { ExtensionPlanPanel } from "./components/ExtensionPlanPanel";
import "../tools/minecraft-tools.css";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useServicePermission } from "../../access/ServiceAccessContext";
import { ServicePermissionNotice } from "../../access/ServicePermissionNotice";
import { useMinecraftExtensionView } from "./hooks/useMinecraftExtensionView";

interface Props {
  id: string;
  admin?: boolean;
  serviceName: string;
  kind?: MinecraftExtensionKind;
}
export function MinecraftExtensions(props: Props) {
  const user = useAuthStore((state) => state.user?.id),
    session = useAuthStore((state) => state.sessionVersion);
  const read = useServicePermission("service:minecraft:extensions:view"),
    write = useServicePermission("service:minecraft:extensions");
  if ((!props.admin && !read) || user === undefined)
    return <ServicePermissionNotice />;
  // Scope drafts and confirmations to the account, session and effective write grant.
  return (
    <ExtensionManager
      key={`${props.id}:${props.admin}:${props.kind}:${user}:${session}:${write}`}
      {...props}
      canWrite={!!props.admin || write}
      scope={`${user}:${session}`}
    />
  );
}
function ExtensionManager({
  id,
  admin = false,
  serviceName,
  kind,
  canWrite,
  scope,
}: Props & { canWrite: boolean; scope: string }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const api = minecraftExtensionsApi(id, admin);
  const [tab, setTab] = useState<"catalog" | "installed" | "history">(
    "catalog",
  );
  const [plan, setPlan] = useState<MinecraftExtensionPlan | null>(null);
  const [project, setProject] = useState<MinecraftExtensionSearchHit | null>(
    null,
  );
  const [confirm, setConfirm] = useState(false);
  const snapshot = useMinecraftExtensionView(id, true, admin);
  const view = snapshot.data
    ? { ...snapshot.data, canManage: snapshot.data.canManage && canWrite }
    : undefined;
  const support = minecraftExtensionSupport(view?.engine);
  const category = kind ?? support?.kind ?? "mod";
  const ready =
    !!view?.compatible &&
    !!view.managementReady &&
    (category !== "modpack" || support?.modpacks === true);
  const prepared = (value: MinecraftExtensionPlan) => {
    setPlan(value);
    setProject(null);
  };
  const prepare = useMutation({
    mutationFn: ({
      projectId,
      versionId,
    }: {
      projectId: string;
      versionId: string;
    }) => api.prepare(projectId, versionId),
    onSuccess: prepared,
  });
  const manage = useMutation({
    mutationFn: ({
      action,
      target,
    }: {
      action: "REMOVE" | "ENABLE" | "DISABLE";
      target: string;
    }) => api.manage(action, target),
    onSuccess: prepared,
  });
  const apply = useMutation({
    mutationFn: (confirmation: string) => {
      if (!plan) throw new Error("MC_EXTENSION_PLAN_EXPIRED");
      return api.apply(plan.id, confirmation);
    },
    onSuccess: () => {
      setConfirm(false);
      setPlan(null);
      void client.invalidateQueries({ queryKey: ["minecraft-extensions", id] });
    },
    // A dispatch may already have consumed its one-use plan; never replay it automatically.
    onError: () => {
      setConfirm(false);
      setPlan(null);
    },
  });
  const busy = prepare.isPending || manage.isPending || apply.isPending;
  const error = snapshot.error ?? prepare.error ?? manage.error ?? apply.error;
  const resetErrors = () => {
    prepare.reset();
    manage.reset();
    apply.reset();
  };
  const softwarePath = `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/${admin ? "software" : "version"}`;
  return (
    <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle p-4">
        <div className="flex gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <Package size={20} />
          </span>
          <div>
            <h2 className="text-base font-semibold">
              {t(`services.minecraftExtensions.titles.${category}`)}
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              {t("services.minecraftExtensions.catalogHelp")}
            </p>
            {view && (
              <p className="mt-2 text-xs text-primary">
                {view.engine} · {view.gameVersion} · Modrinth
              </p>
            )}
          </div>
        </div>
        <button
          className="mc-button inline-flex items-center gap-2"
          disabled={snapshot.isFetching || busy}
          onClick={() => {
            resetErrors();
            void snapshot.refetch();
          }}
        >
          <RefreshCw size={13} />
          {t("common.refresh")}
        </button>
      </header>
      <div className="space-y-4 p-4">
        {snapshot.isPending && <p role="status">{t("common.loading")}</p>}
        <MinecraftActionFeedback error={error} success={apply.isSuccess} />
        {view && !ready && (
          <div className="space-y-2 rounded-xl border border-amber-400/25 p-3 text-sm text-amber-200">
            <p>
              {t(
                `services.minecraftExtensions.${!view.managementReady ? "agentUpdate" : "engineMismatch"}`,
                {
                  configured: view.configuredEngine,
                  detected: view.detectedEngine ?? view.engine,
                },
              )}
            </p>
            <Link className="inline-block text-primary" to={softwarePath}>
              {t("services.minecraftExtensions.openSoftware")}
            </Link>
          </div>
        )}
        {view?.running && (
          <p className="rounded-xl border border-amber-400/25 p-3 text-xs text-amber-200">
            {t("services.minecraftExtensions.stopBefore")}
          </p>
        )}
        {view && !view.canManage && (
          <p className="text-xs text-text-secondary">
            {t("services.access.readOnly.help")}
          </p>
        )}
        {ready && (
          <>
            <nav
              className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
              aria-label={t("services.minecraftExtensions.navigation")}
            >
              {(["catalog", "installed", "history"] as const).map((value) => (
                <button
                  key={value}
                  className={`mc-button ${tab === value ? "bg-primary/10 text-primary" : ""}`}
                  aria-pressed={tab === value}
                  onClick={() => setTab(value)}
                >
                  {t(`services.minecraftExtensions.tabs.${value}`)}
                </button>
              ))}
            </nav>
            {plan && (
              <ExtensionPlanPanel
                key={plan.id}
                plan={plan}
                busy={busy}
                running={view?.running === true}
                onCancel={() => setPlan(null)}
                onApply={() => {
                  if (plan.action === "REMOVE" || plan.pack) setConfirm(true);
                  else apply.mutate(serviceName);
                }}
              />
            )}
            {tab === "catalog" && view && (
              <ExtensionCatalog
                key={`${view.engine}:${view.gameVersion}:${category}`}
                id={id}
                admin={admin}
                scope={scope}
                view={view}
                category={category}
                busy={busy}
                onSelect={(hit) => {
                  resetErrors();
                  setProject(hit);
                }}
              />
            )}
            {tab === "installed" && view && (
              <InstalledExtensions
                view={view}
                kind={support?.kind ?? "mod"}
                busy={busy}
                onManage={(action, target) => {
                  resetErrors();
                  manage.mutate({ action, target });
                }}
                onUpdate={(file) => {
                  resetErrors();
                  setProject({
                    projectId: file.projectId!,
                    title: file.filename,
                    description: "",
                    kind: file.kind,
                  });
                }}
              />
            )}
            {tab === "history" && (
              <ol className="space-y-2">
                {view?.history.length === 0 && (
                  <li className="text-sm text-text-secondary">
                    {t("services.minecraftExtensions.noHistory")}
                  </li>
                )}
                {view?.history.map((entry, index) => (
                  <li
                    key={`${entry.at}:${index}`}
                    className="rounded-xl border border-border-subtle p-3 text-xs"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-medium">
                        {t(
                          `services.minecraftExtensions.actions.${entry.action ?? "INSTALL"}`,
                        )}
                      </span>
                      <time className="text-text-secondary">
                        {new Date(entry.at).toLocaleString(
                          i18n.resolvedLanguage,
                        )}
                      </time>
                    </div>
                    <p className="mt-2 break-all text-text-secondary">
                      {entry.filenames.join(", ")}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
        {project && view && (
          <ExtensionVersionsDialog
            key={project.projectId}
            id={id}
            admin={admin}
            hit={project}
            engine={view.engine}
            gameVersion={view.gameVersion}
            canManage={view.canManage && ready}
            busy={busy}
            error={prepare.error}
            onClose={() => setProject(null)}
            onPrepare={(versionId) =>
              prepare.mutate({ projectId: project.projectId, versionId })
            }
          />
        )}
        {confirm && plan && (
          <MinecraftOperationConfirm
            title={t("services.minecraftExtensions.plan")}
            description={t("services.minecraftExtensions.backupBefore")}
            serviceName={serviceName}
            requireName
            busy={apply.isPending}
            destructive={plan.action === "REMOVE"}
            onCancel={() => setConfirm(false)}
            onConfirm={(value) => apply.mutate(value)}
          />
        )}
      </div>
    </section>
  );
}
