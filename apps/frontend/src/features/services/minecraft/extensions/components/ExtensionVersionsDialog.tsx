import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { MinecraftExtensionSearchHit } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { MinecraftActionFeedback } from "../../tools/components/MinecraftActionFeedback";
import { minecraftExtensionsApi } from "../api/minecraftExtensionsApi";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { ModpackRequirements } from "./ModpackRequirements";

export function ExtensionVersionsDialog({
  id,
  admin,
  hit,
  engine,
  gameVersion,
  canManage,
  busy,
  error,
  onClose,
  onPrepare,
}: {
  id: string;
  admin: boolean;
  hit: MinecraftExtensionSearchHit;
  engine: string;
  gameVersion: string;
  canManage: boolean;
  busy: boolean;
  error: unknown;
  onClose: () => void;
  onPrepare: (versionId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user?.id),
    session = useAuthStore((state) => state.sessionVersion);
  const [selected, setSelected] = useState("");
  const versions = useQuery({
    queryKey: [
      "minecraft-extension-versions",
      id,
      admin,
      user,
      session,
      hit.projectId,
      engine,
      gameVersion,
    ],
    queryFn: ({ signal }) =>
      minecraftExtensionsApi(id, admin).versions(hit.projectId, signal),
    retry: false,
  });
  const selection =
    selected ||
    versions.data?.find((version) => version.channel === "release")?.id ||
    "";
  return (
    <Modal
      open
      title={hit.title}
      description={`${engine} · ${gameVersion} · Modrinth`}
      busy={busy}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button className="mc-button" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button
            className="mc-primary"
            disabled={
              busy ||
              !canManage ||
              !versions.data?.some((row) => row.id === selection)
            }
            onClick={() => onPrepare(selection)}
          >
            {busy
              ? t("common.loading")
              : t("services.minecraftExtensions.prepare")}
          </button>
        </div>
      }
    >
      <p className="mb-4 text-sm text-text-secondary">{hit.description}</p>
      <MinecraftActionFeedback error={versions.error ?? error} />
      <ModpackRequirements error={error} id={id} admin={admin} />
      {versions.isPending && <p role="status">{t("common.loading")}</p>}
      {versions.data?.length === 0 && (
        <p>{t("services.minecraftExtensions.noVersions")}</p>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-3 text-sm font-semibold">
          {t("services.minecraftExtensions.compatibleVersions")}
        </legend>
        {versions.data?.map((version) => (
          <label
            key={version.id}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${selection === version.id ? "border-primary bg-primary/5" : "border-border-subtle"}`}
          >
            <input
              type="radio"
              name="extension-version"
              value={version.id}
              checked={selection === version.id}
              disabled={busy}
              onChange={() => setSelected(version.id)}
            />
            <span className="min-w-0 flex-1">
              <span className="block break-words font-medium">
                {version.name}
              </span>
              <span className="mt-1 block text-xs text-text-secondary">
                {version.version} ·{" "}
                {version.publishedAt &&
                Number.isFinite(Date.parse(version.publishedAt))
                  ? new Date(version.publishedAt).toLocaleDateString(
                      i18n.resolvedLanguage,
                    )
                  : version.id}
              </span>
            </span>
            <span
              className={`text-xs ${version.channel === "release" ? "text-emerald-300" : "text-amber-300"}`}
            >
              {t(`services.minecraftExtensions.channels.${version.channel}`)}
            </span>
          </label>
        ))}
      </fieldset>
      {hit.kind === "modpack" && (
        <p className="mt-4 rounded-xl border border-amber-400/25 p-3 text-sm text-amber-200">
          {t("services.minecraftExtensions.modpackHelp")}
        </p>
      )}
    </Modal>
  );
}
