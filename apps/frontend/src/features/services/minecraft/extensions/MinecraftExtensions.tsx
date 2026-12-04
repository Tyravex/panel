import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type {
  MinecraftExtensionPlan,
  MinecraftExtensionSearchHit,
  MinecraftExtensionsView,
} from "@shared/types";
import { api } from "@/shared/api/client";
import { MinecraftActionFeedback } from "../tools/components/MinecraftActionFeedback";
import { MinecraftOperationConfirm } from "../tools/components/MinecraftOperationConfirm";
import "../tools/minecraft-tools.css";

export function MinecraftExtensions({
  id,
  admin = false,
  serviceName,
}: {
  id: string;
  admin?: boolean;
  serviceName: string;
}) {
  const { t } = useTranslation(),
    client = useQueryClient();
  const base = `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/minecraft-extensions`;
  const [query, setQuery] = useState(""),
    [term, setTerm] = useState(""),
    [plan, setPlan] = useState<MinecraftExtensionPlan | null>(null),
    [confirm, setConfirm] = useState(false);
  const snapshot = useQuery({
    queryKey: ["minecraft-extensions", id, admin],
    queryFn: async () =>
      (
        await api.get<
          MinecraftExtensionsView & {
            engine: string;
            gameVersion: string;
            canManage: boolean;
          }
        >(base, { timeout: 45000 })
      ).data,
    retry: false,
  });
  const search = useQuery({
    queryKey: ["minecraft-extension-search", id, admin, term],
    queryFn: async () =>
      (
        await api.get<MinecraftExtensionSearchHit[]>(`${base}/search`, {
          params: { q: term },
        })
      ).data,
    enabled: !!term,
    retry: false,
  });
  const prepare = useMutation({
    mutationFn: async (projectId: string) =>
      (
        await api.post<MinecraftExtensionPlan>(
          `${base}/plan`,
          { projectId },
          { timeout: 120000 },
        )
      ).data,
    onSuccess: setPlan,
  });
  const apply = useMutation({
    mutationFn: async (confirmation: string) =>
      (
        await api.post(
          `${base}/apply`,
          { planId: plan?.id, confirmation },
          { timeout: 180000 },
        )
      ).data,
    onSuccess: () => {
      setConfirm(false);
      setPlan(null);
      void client.invalidateQueries({ queryKey: ["minecraft-extensions", id] });
    },
  });
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
      <header>
        <h2 className="text-xl font-semibold">
          {t("services.minecraftExtensions.title")}
        </h2>
        <p className="mt-2 text-sm text-text-secondary">
          {t("services.minecraftExtensions.help")}
        </p>
        {snapshot.data && (
          <p className="mt-2 text-xs text-primary">
            {snapshot.data.engine} · {snapshot.data.gameVersion} · Modrinth
          </p>
        )}
      </header>
      <p className="rounded-xl border border-amber-400/30 p-3 text-sm text-amber-200">
        {t("services.minecraftExtensions.safety")}
      </p>
      <MinecraftActionFeedback
        error={snapshot.error ?? search.error ?? prepare.error ?? apply.error}
        success={apply.isSuccess}
      />
      <form
        className="flex gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(query.trim());
        }}
      >
        <input
          className="mc-input min-w-0 flex-1"
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={t("common.search")}
          placeholder={t("services.minecraftExtensions.searchPlaceholder")}
        />
        <button className="mc-primary">{t("common.search")}</button>
      </form>
      {search.isFetching && <p role="status">{t("common.loading")}</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {search.data?.map((hit) => (
          <article
            key={hit.projectId}
            className="rounded-xl border border-border-subtle p-4"
          >
            <h3 className="font-semibold">{hit.title}</h3>
            <p className="mt-2 text-sm text-text-secondary">
              {hit.description}
            </p>
            <p className="mt-2 text-xs text-primary">
              {t(`services.minecraftExtensions.kinds.${hit.kind}`)}
            </p>
            <button
              className="mc-button mt-3"
              disabled={
                prepare.isPending ||
                apply.isPending ||
                !snapshot.data?.canManage
              }
              onClick={() => prepare.mutate(hit.projectId)}
            >
              {t("services.minecraftExtensions.prepare")}
            </button>
          </article>
        ))}
      </div>
      {plan && (
        <section className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <h3 className="font-semibold">
            {t("services.minecraftExtensions.plan")}
          </h3>
          <p className="text-sm">
            {plan.engine} · {plan.gameVersion} ·{" "}
            {(plan.bytes / 1048576).toFixed(1)} MiB
          </p>
          <p className="text-xs text-text-secondary">
            {t("services.minecraftExtensions.expires", {
              at: new Date(plan.expiresAt).toLocaleTimeString(),
            })}
          </p>
          <ul className="space-y-2">
            {plan.files.map((file) => (
              <li
                className="break-all font-mono text-xs"
                key={file.destination ?? `${file.kind}:${file.filename}`}
              >
                {file.destination ??
                  `${file.kind === "plugin" ? "plugins" : "mods"}/${file.filename}`}
                <span className="block text-text-secondary">
                  SHA-512: {file.sha512}
                </span>
              </li>
            ))}
          </ul>
          {plan.remove.length > 0 && (
            <p className="break-all text-xs text-amber-200">
              {t("services.minecraftExtensions.replaced")}:{" "}
              {plan.remove.join(", ")}
            </p>
          )}
          <button
            className="mc-primary"
            disabled={apply.isPending}
            onClick={() => setConfirm(true)}
          >
            {t("services.minecraftExtensions.install")}
          </button>
          <button className="mc-button ml-3" onClick={() => setPlan(null)}>
            {t("common.cancel")}
          </button>
        </section>
      )}
      <section className="space-y-3">
        <h3 className="font-semibold">
          {t("services.minecraftExtensions.installed")}
        </h3>
        {snapshot.data?.installed.map((entry) => (
          <article
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle p-3"
            key={entry.destination ?? `${entry.kind}:${entry.filename}`}
          >
            <div className="min-w-0">
              <p className="break-all text-sm">{entry.filename}</p>
              <p className="mt-1 text-xs text-text-secondary">
                {entry.versionId} · {entry.installedAt}
              </p>
            </div>
            <button
              className="mc-button"
              disabled={
                prepare.isPending ||
                apply.isPending ||
                !snapshot.data?.canManage
              }
              onClick={() => prepare.mutate(entry.projectId)}
            >
              {t("services.minecraftExtensions.checkUpdate")}
            </button>
          </article>
        ))}
        {snapshot.data?.installed.length === 0 && (
          <p className="text-sm text-text-secondary">
            {t("services.minecraftExtensions.empty")}
          </p>
        )}
      </section>
      <details className="rounded-xl border border-border-subtle p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          {t("services.minecraftExtensions.history")}
        </summary>
        <ol className="mt-3 space-y-3">
          {snapshot.data?.history.map((entry, index) => (
            <li key={`${entry.at}:${index}`} className="text-xs">
              <time>{new Date(entry.at).toLocaleString()}</time>
              <p className="mt-1 break-all text-text-secondary">
                {entry.filenames.join(", ")}
              </p>
            </li>
          ))}
        </ol>
      </details>
      {confirm && (
        <MinecraftOperationConfirm
          title={t("services.minecraftExtensions.install")}
          description={t("services.minecraftExtensions.safety")}
          serviceName={serviceName}
          requireName
          busy={apply.isPending}
          onCancel={() => setConfirm(false)}
          onConfirm={(value) => apply.mutate(value)}
        />
      )}
    </section>
  );
}
