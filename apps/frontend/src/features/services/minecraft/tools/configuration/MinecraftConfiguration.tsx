import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MinecraftConfigurationView } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { useMinecraftRead } from "../hooks/useMinecraftTools";
import { useMinecraftAction } from "../hooks/useMinecraftAction";
import { MinecraftActionFeedback } from "../components/MinecraftActionFeedback";
import { MinecraftToolNotice } from "../components/MinecraftToolNotice";
import { MinecraftServerListPreview } from "../presentation/MinecraftServerListPreview";
import { MinecraftPropertyInput } from "./MinecraftPropertyInput";
import { minecraftToolsError } from "../lib/minecraftToolsError";
import {
  changeMinecraftConfigurationDraft,
  deriveMinecraftConfigurationDraft,
  type MinecraftConfigurationDraftState,
} from "./minecraftConfigurationDraft";

export function MinecraftConfiguration({
  id,
  admin,
  canManage,
  stopped,
  motdOnly = false,
  previewIcon,
}: {
  id: string;
  admin: boolean;
  canManage: boolean;
  stopped: boolean;
  motdOnly?: boolean;
  previewIcon?: string;
}) {
  const { t } = useTranslation();
  const actor = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const query = useMinecraftRead<MinecraftConfigurationView>(
    id,
    "config",
    true,
    admin,
  );
  if (!query.data)
    return (
      <div className="space-y-3">
        {!query.error && (
          <p role="status" className="text-sm text-text-secondary">
            {t("common.loading")}
          </p>
        )}
        <MinecraftActionFeedback error={query.error} />
        {!!query.error && (
          <button
            type="button"
            className="mc-button"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {t("common.refresh")}
          </button>
        )}
      </div>
    );
  return (
    <MinecraftConfigurationForm
      key={JSON.stringify([id, admin, motdOnly, actor, session])}
      id={id}
      admin={admin}
      snapshot={query.data}
      readAt={query.dataUpdatedAt ?? 0}
      readError={query.error}
      refreshing={query.isFetching}
      reload={() => void query.refetch()}
      canManage={canManage}
      stopped={stopped}
      motdOnly={motdOnly}
      previewIcon={previewIcon}
    />
  );
}

function MinecraftConfigurationForm({
  id,
  admin,
  snapshot,
  readAt,
  readError,
  refreshing,
  reload,
  canManage,
  stopped,
  motdOnly,
  previewIcon,
}: {
  id: string;
  admin: boolean;
  snapshot: MinecraftConfigurationView;
  readAt: number;
  readError: unknown;
  refreshing: boolean;
  reload: () => void;
  canManage: boolean;
  stopped: boolean;
  motdOnly: boolean;
  previewIcon?: string;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<MinecraftConfigurationDraftState>({
    edit: null,
  });
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState("all");
  const { base, values, dirty, conflict } = deriveMinecraftConfigurationDraft(
    draft,
    snapshot,
    readAt,
  );
  const action = useMinecraftAction(id, admin);
  const guard = useUnsavedChanges(dirty || action.isPending);
  const fields = base.fields.filter(
    (field) =>
      (motdOnly ? field.key === "motd" : field.key !== "motd") &&
      (category === "all" || field.category === category) &&
      (field.key + " " + t(`services.minecraftTools.fields.${field.key}`))
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <form
      className="space-y-5"
      aria-busy={refreshing}
      onSubmit={async (event) => {
        event.preventDefault();
        if (
          !dirty ||
          !canManage ||
          !stopped ||
          action.isPending ||
          refreshing ||
          readError
        )
          return;
        const changed = Object.fromEntries(
          Object.entries(values).filter(
            ([key, value]) => base.values[key] !== value,
          ),
        );
        try {
          const result = await action.mutateAsync({
            operation: "config.save",
            input: { revision: base.revision, values: changed },
          });
          setDraft({
            edit: null,
            acknowledged: {
              previousRevision: snapshot.revision,
              readAt,
              snapshot: {
                ...base,
                values: { ...values },
                revision:
                  typeof result.revision === "string"
                    ? result.revision
                    : base.revision,
              },
            },
          });
        } catch {
          /* Keep the original draft and CAS revision after failed writes. */
        }
      }}
    >
      {refreshing && (
        <p role="status" className="text-sm text-text-secondary">
          {t("services.minecraftTools.configurationRefreshing")}
        </p>
      )}
      {!!readError && (
        <div className="space-y-3 rounded-xl border border-red-400/25 p-3">
          <p role="alert" className="text-sm text-red-300">
            {t("services.minecraftTools.configurationRefreshFailed")}{" "}
            <span className="mt-1 block text-xs">
              {minecraftToolsError(readError, t)}
            </span>
          </p>
          <button
            type="button"
            className="mc-button"
            disabled={refreshing}
            onClick={reload}
          >
            {t("common.refresh")}
          </button>
        </div>
      )}
      {conflict && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-amber-400/30 p-3 text-sm"
        >
          <p>{t("services.minecraftTools.newConfiguration")}</p>
          <p className="text-amber-300">
            {t("services.minecraftTools.conflict")}
          </p>
          <button
            type="button"
            className="mc-button"
            onClick={() => guard.requestAction(() => setDraft({ edit: null }))}
          >
            {t("services.minecraftTools.loadConfiguration")}
          </button>
        </div>
      )}
      <MinecraftToolNotice readiness="offline" />
      {!motdOnly && (
        <p role="note" className="text-sm text-text-secondary">
          {t("services.live.managedMinecraftNetwork")}
        </p>
      )}
      {!motdOnly && (
        <div className="flex flex-wrap gap-3">
          <input
            className="mc-input flex-1"
            aria-label={t("common.search")}
            placeholder={t("common.search")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            className="mc-input"
            aria-label={t("services.minecraftTools.configurationCategory")}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {[
              "all",
              "gameplay",
              "world",
              "players",
              "performance",
              "presentation",
            ].map((value) => (
              <option key={value} value={value}>
                {t(`services.minecraftTools.categories.${value}`)}
              </option>
            ))}
          </select>
        </div>
      )}
      <fieldset className="grid gap-5 sm:grid-cols-2">
        {fields.map((field) => (
          <MinecraftPropertyInput
            key={field.key}
            field={field}
            disabled={!canManage || action.isPending}
            value={values[field.key] ?? ""}
            onChange={(value) =>
              setDraft((current) =>
                changeMinecraftConfigurationDraft(
                  current,
                  snapshot,
                  readAt,
                  field.key,
                  value,
                ),
              )
            }
          />
        ))}
      </fieldset>
      {motdOnly && (
        <MinecraftServerListPreview
          motd={values.motd ?? ""}
          icon={previewIcon}
        />
      )}
      <MinecraftActionFeedback
        error={action.error}
        success={
          action.isSuccess &&
          !dirty &&
          !!draft.acknowledged &&
          base.revision === draft.acknowledged.snapshot.revision
        }
      />
      <button
        className="mc-primary"
        disabled={
          !dirty ||
          !canManage ||
          !stopped ||
          action.isPending ||
          refreshing ||
          !!readError
        }
      >
        {action.isPending ? t("common.loading") : t("common.save")}
      </button>
    </form>
  );
}
