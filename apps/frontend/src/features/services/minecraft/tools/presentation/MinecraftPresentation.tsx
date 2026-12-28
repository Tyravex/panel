import { useRef, useState } from "react";
import { ImagePlus, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { MinecraftConfiguration } from "../configuration/MinecraftConfiguration";
import { useMinecraftRead } from "../hooks/useMinecraftTools";
import { useMinecraftAction } from "../hooks/useMinecraftAction";
import { MinecraftActionFeedback } from "../components/MinecraftActionFeedback";
import { MinecraftIconGallery } from "./MinecraftIconGallery";
import type { MinecraftServerIcon } from "@shared/types";
import { useServicePermission } from "../../../access/ServiceAccessContext";
type PresentationProps = {
  id: string;
  admin: boolean;
  canManage: boolean;
  stopped: boolean;
};
export function MinecraftPresentation(props: PresentationProps) {
  const actor = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  return (
    <MinecraftPresentationForm
      key={JSON.stringify([props.id, props.admin, actor, session])}
      {...props}
    />
  );
}
function MinecraftPresentationForm({
  id,
  admin,
  canManage,
  stopped,
}: PresentationProps) {
  const appearanceRead = useServicePermission("service:appearance:view");
  const appearanceWrite = useServicePermission("service:appearance:manage");
  const configurationRead = useServicePermission(
    "service:minecraft:configuration:view",
  );
  const canReadIcon = admin || appearanceRead;
  const canManageIcon = admin ? canManage : appearanceRead && appearanceWrite;
  const { t } = useTranslation(),
    icon = useMinecraftRead<MinecraftServerIcon>(id, "icon", true, admin),
    input = useRef<HTMLInputElement>(null),
    [file, setFile] = useState<{
      content: string;
      url: string;
      revision: string;
    } | null>(null),
    [error, setError] = useState("");
  const action = useMinecraftAction(id, admin);
  useUnsavedChanges(!!file || action.isPending);
  const pick = async (selected?: File) => {
    if (!canManageIcon || !selected || !icon.data) return;
    if (
      selected.size > 5 * 1024 * 1024 ||
      !["image/png", "image/jpeg", "image/webp"].includes(selected.type)
    ) {
      setError(t("services.minecraftTools.iconInvalid"));
      return;
    }
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(selected);
      });
      setFile({
        content: content.slice(content.indexOf(",") + 1),
        url: content,
        revision: icon.data.revision,
      });
      setError("");
    } catch {
      setError(t("services.minecraftTools.iconInvalid"));
    }
  };
  const save = async (remove = false) => {
    if (!canManageIcon || !stopped || action.isPending || !icon.data) return;
    try {
      await action.mutateAsync({
        operation: "icon.save",
        input: {
          revision: remove
            ? icon.data.revision
            : (file?.revision ?? icon.data.revision),
          contentBase64: remove ? "" : (file?.content ?? ""),
        },
      });
      setFile(null);
    } catch {
      /* Rendered below. */
    }
  };
  return (
    <div className="space-y-7">
      {canReadIcon && (
        <section className="space-y-4">
          <h3 className="text-lg font-semibold">
            {t("services.minecraftTools.icon")}
          </h3>
          <p className="text-sm text-text-secondary">
            {t("services.minecraftTools.iconHelp")}
          </p>
          {canManageIcon && (
            <>
              <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void pick(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={action.isPending || !icon.data}
                className="flex w-full items-center gap-5 rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5 p-6 text-left hover:border-primary disabled:opacity-40"
                onClick={() => input.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (canManageIcon && !action.isPending)
                    void pick(e.dataTransfer.files[0]);
                }}
              >
                {file?.url || icon.data?.contentBase64 ? (
                  <img
                    src={
                      file?.url ??
                      `data:image/png;base64,${icon.data!.contentBase64}`
                    }
                    alt=""
                    className="size-24 rounded-xl object-cover"
                  />
                ) : (
                  <ImagePlus size={64} className="text-primary" />
                )}
                <span>
                  <span className="flex items-center gap-2 font-semibold">
                    <Upload size={18} />
                    {t("services.minecraftTools.chooseIcon")}
                  </span>
                  <span className="mt-2 block text-sm text-text-secondary">
                    PNG / JPEG / WebP · 5 MiB
                  </span>
                </span>
              </button>
              <div className="flex gap-3">
                <button
                  type="button"
                  className="mc-primary"
                  disabled={!file || !stopped || action.isPending}
                  onClick={() => void save()}
                >
                  {t("services.minecraftTools.applyIcon")}
                </button>
                <button
                  type="button"
                  className="mc-button text-red-300"
                  disabled={
                    !icon.data?.contentBase64 || !stopped || action.isPending
                  }
                  onClick={() => void save(true)}
                >
                  {t("services.minecraftTools.removeIcon")}
                </button>
                {file && (
                  <button
                    type="button"
                    className="mc-button"
                    onClick={() => setFile(null)}
                  >
                    {t("common.cancel")}
                  </button>
                )}
              </div>
            </>
          )}
          {!canManageIcon && icon.data?.contentBase64 && (
            <img
              src={`data:image/png;base64,${icon.data.contentBase64}`}
              alt=""
              className="size-24 rounded-xl object-cover"
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          <MinecraftActionFeedback
            error={action.error ?? icon.error}
            success={action.isSuccess}
          />
          <p className="text-xs leading-5 text-text-secondary">
            {t("services.minecraftTools.headerIconHelp")}
          </p>
          {canManageIcon && (
            <MinecraftIconGallery
              key={`${id}:${admin}`}
              id={id}
              admin={admin}
              disabled={action.isPending || !icon.data}
              onSelect={pick}
            />
          )}
        </section>
      )}
      {(admin || configurationRead) && (
        <section className="space-y-4 border-t border-border-subtle pt-6">
          <h3 className="text-lg font-semibold">MOTD</h3>
          <MinecraftConfiguration
            id={id}
            admin={admin}
            canManage={canManage}
            stopped={stopped}
            motdOnly
            previewIcon={
              file?.url ??
              (icon.data?.contentBase64
                ? `data:image/png;base64,${icon.data.contentBase64}`
                : undefined)
            }
          />
        </section>
      )}
    </div>
  );
}
