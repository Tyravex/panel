import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MinecraftToolInput, MinecraftToolsAvailability, MinecraftWorldsView } from "@shared/types";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { minecraftToolsApi } from "../api/minecraftToolsApi";
import { useMinecraftRead } from "../hooks/useMinecraftTools";
import { useMinecraftAction } from "../hooks/useMinecraftAction";
import { MinecraftActionFeedback } from "../components/MinecraftActionFeedback";
import { MinecraftToolNotice } from "../components/MinecraftToolNotice";
import { MinecraftOperationConfirm } from "../components/MinecraftOperationConfirm";
import { useServicePermission } from "../../../access/ServiceAccessContext";
export function MinecraftWorlds({
  id,
  admin,
  availability,
  stopped,
}: {
  id: string;
  admin: boolean;
  availability: MinecraftToolsAvailability;
  stopped: boolean;
}) {
  const canReadFiles = useServicePermission("service:files:read");
  const canReadSecrets = useServicePermission("service:files:secrets");
  const canExport =
    availability.canManage && (admin || (canReadFiles && canReadSecrets));
  const { t, i18n } = useTranslation(),
    query = useMinecraftRead<MinecraftWorldsView>(id, "worlds", true, admin),
    action = useMinecraftAction(id, admin);
  const [mode, setMode] = useState<"create" | "import" | "clone">("create"),
    [name, setName] = useState(""),
    [seed, setSeed] = useState(""),
    [generator, setGenerator] = useState("default"),
    [template, setTemplate] = useState(""),
    [source, setSource] = useState(""),
    [search, setSearch] = useState(""),
    [clone, setClone] = useState(""),
    [confirm, setConfirm] = useState<{
      operation: string;
      input: MinecraftToolInput;
    } | null>(null);
  useUnsavedChanges(!!name || !!seed || !!source || action.isPending);
  const run = async (operation: string, input: MinecraftToolInput) => {
    try {
      const result = await action.mutateAsync({
        operation,
        input: { ...input, revision: input.revision ?? query.data?.revision },
      });
      setConfirm(null);
      if (
        typeof result.downloadPath === "string" &&
        typeof result.operationId === "string"
      )
        minecraftToolsApi.download(id, result.operationId, admin);
      return true;
    } catch {
      return false;
    }
  };
  return (
    <div className="space-y-5">
      <MinecraftToolNotice readiness="offline" />
      {availability.canManage && (
        <div className="rounded-xl border border-border-subtle p-4">
          <div className="mb-4 flex flex-wrap gap-2">
            {(["create", "import"] as const).map((value) => (
              <button
                type="button"
                key={value}
                className={`mc-button ${mode === value ? "text-primary" : ""}`}
                onClick={() => setMode(value)}
              >
                {t(`services.minecraftTools.worldActions.${value}`)}
              </button>
            ))}
          </div>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                !availability.canManage ||
                !stopped ||
                action.isPending ||
                !query.data
              )
                return;
              if (
                await run(
                  `world.${mode}`,
                  mode === "create"
                    ? {
                        name,
                        seed,
                        values: template ? { template } : { generator },
                      }
                    : mode === "clone"
                      ? { name: clone, target: name }
                      : { target: name, source },
                )
              ) {
                setName("");
                setSeed("");
                setSource("");
                setMode("create");
              }
            }}
          >
            {mode === "clone" && (
              <p className="text-sm">
                {t("services.minecraftTools.cloneFrom", { name: clone })}
              </p>
            )}
            <label className="block text-sm">
              {t("services.minecraftTools.worldName")}
              <input
                className="mc-input mt-2 w-full"
                required
                maxLength={64}
                value={name}
                disabled={action.isPending}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {mode === "create" && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    {t("services.minecraftTools.worldCreator.generator")}
                    <select
                      className="mc-input mt-2 w-full"
                      value={generator}
                      disabled={!!template}
                      onChange={(e) => setGenerator(e.target.value)}
                    >
                      {(query.data?.generators ?? ["default"]).map((value) => (
                        <option key={value} value={value}>
                          {t(
                            `services.minecraftTools.worldCreator.generators.${value}`,
                          )}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    {t("services.minecraftTools.worldCreator.template")}
                    <select
                      className="mc-input mt-2 w-full"
                      value={template}
                      onChange={(e) => setTemplate(e.target.value)}
                    >
                      <option value="">
                        {t("services.minecraftTools.worldCreator.noTemplate")}
                      </option>
                      {query.data?.templates
                        ?.filter((item) => item.kind === "map")
                        .map((item) => (
                          <option
                            key={item.id}
                            value={item.id}
                            disabled={!item.available}
                          >
                            {t(
                              `services.minecraftTools.worldCreator.templates.${item.id}`,
                            )}{" "}
                            · v{item.version}
                            {!item.available
                              ? ` — ${t("services.minecraftTools.worldCreator.unavailable")}`
                              : ""}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {query.data?.templates?.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-border-subtle bg-background/30 p-3 text-sm"
                    >
                      <h4 className="font-semibold">
                        {t(
                          `services.minecraftTools.worldCreator.templates.${item.id}`,
                        )}{" "}
                        <span className="text-xs text-text-secondary">
                          v{item.version}
                        </span>
                      </h4>
                      <p className="mt-1 text-xs text-text-secondary">
                        {t(
                          `services.minecraftTools.worldCreator.${item.kind === "map" ? "map" : "pluginMode"}`,
                        )}
                      </p>
                      <p className="mt-2 text-xs">
                        {t(
                          `services.minecraftTools.worldCreator.${item.available ? "ready" : item.kind === "map" ? "versionRequired" : "pluginRequired"}`,
                          { version: item.minGameVersion },
                        )}
                      </p>
                      {item.minGameVersion && (
                        <p className="mt-2 text-[11px] text-text-secondary">
                          Minecraft ≥ {item.minGameVersion}
                        </p>
                      )}
                      {item.source && !item.available && (
                        <code className="mt-2 block break-all text-[11px]">
                          /{item.source}
                        </code>
                      )}
                      {!!item.engines?.length && (
                        <p className="mt-2 text-[11px] text-text-secondary">
                          {item.engines.join(" / ")}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
                <label className="block text-sm">
                  {t("services.minecraftTools.seed")}
                  <input
                    className="mc-input mt-2 w-full"
                    maxLength={128}
                    value={seed}
                    disabled={!!template}
                    onChange={(e) => setSeed(e.target.value)}
                  />
                </label>
                <p className="text-xs text-text-secondary">
                  {t("services.minecraftTools.worldCreator.help")}
                </p>
              </>
            )}
            {mode === "import" && (
              <>
                <MinecraftToolNotice readiness="import" />
                <label className="block text-sm">
                  {t("services.minecraftTools.importPath")}
                  <input
                    className="mc-input mt-2 w-full"
                    required
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    placeholder="/imports/world"
                  />
                </label>
              </>
            )}
            <button
              className="mc-primary"
              disabled={
                !availability.canManage ||
                !stopped ||
                action.isPending ||
                !query.data
              }
            >
              {t(`services.minecraftTools.worldActions.${mode}`)}
            </button>
          </form>
        </div>
      )}
      <MinecraftActionFeedback
        error={action.error ?? query.error}
        success={action.isSuccess}
      />
      <input
        className="mc-input w-full"
        aria-label={t("common.search")}
        placeholder={t("common.search")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="space-y-3">
        {query.data?.worlds
          .filter((world) =>
            world.name.toLowerCase().includes(search.toLowerCase()),
          )
          .map((world) => (
            <article
              key={world.name}
              className="rounded-xl border border-border-subtle p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold">
                    {world.name}{" "}
                    {world.active && (
                      <span className="ml-2 text-xs text-emerald-300">
                        {t("services.minecraftTools.activeWorld")}
                      </span>
                    )}
                  </h3>
                  <p className="mt-2 text-sm text-text-secondary">
                    {(world.bytes / 1048576).toLocaleString(i18n.language, {
                      maximumFractionDigits: 1,
                    })}{" "}
                    MiB ·{" "}
                    {world.generated
                      ? t("services.minecraftTools.generated")
                      : t("services.minecraftTools.generationPending")}
                  </p>
                  {!!world.dimensions.length && (
                    <p className="mt-1 text-xs text-text-secondary">
                      {t("services.minecraftTools.dimensions")}:{" "}
                      {world.dimensions.join(", ")}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {["activate", "clone", "export", "delete"]
                    .filter((operation) =>
                      operation === "delete"
                        ? availability.canDeleteWorld
                        : operation === "export"
                          ? canExport
                          : availability.canManage,
                    )
                    .map((operation) => (
                      <button
                        type="button"
                        key={operation}
                        className={`mc-button ${operation === "delete" ? "text-red-300" : ""}`}
                        disabled={
                          !stopped ||
                          action.isPending ||
                          (operation === "delete" &&
                            (!availability.canDeleteWorld || world.active)) ||
                          (operation === "activate" && world.active) ||
                          (operation === "export" && !world.generated)
                        }
                        onClick={() => {
                          if (operation === "clone") {
                            setMode("clone");
                            setClone(world.name);
                            setName(`${world.name.slice(0, 58)}-copy`);
                          } else if (operation === "export")
                            void run("world.export", { name: world.name });
                          else
                            setConfirm({
                              operation: `world.${operation}`,
                              input: {
                                name: world.name,
                                revision: query.data?.revision,
                              },
                            });
                        }}
                      >
                        {t(`services.minecraftTools.worldActions.${operation}`)}
                      </button>
                    ))}
                </div>
              </div>
            </article>
          ))}
      </div>
      {query.data && !query.data.worlds.length && (
        <p className="text-sm text-text-secondary">
          {t("services.minecraftTools.noWorlds")}
        </p>
      )}
      {confirm && (
        <MinecraftOperationConfirm
          title={t(
            `services.minecraftTools.worldActions.${confirm.operation.split(".")[1]}`,
          )}
          description={t("services.minecraftTools.worldBackupHelp")}
          serviceName={availability.serviceName}
          requireName={confirm.operation === "world.delete"}
          destructive={confirm.operation === "world.delete"}
          busy={action.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={(confirmation) =>
            void run(confirm.operation, { ...confirm.input, confirmation })
          }
        />
      )}
    </div>
  );
}
