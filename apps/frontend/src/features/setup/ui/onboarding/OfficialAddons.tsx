import { resolvePluginPresentation } from "@shared/types";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { SetupOnboardingCatalogItem } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import type { useSetupOnboarding } from "../../model/useSetupOnboarding";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { setupButton } from "../setupStyles";
export function OfficialAddons({
  model,
}: {
  model: ReturnType<typeof useSetupOnboarding>;
}) {
  const { t, i18n } = useSetupTranslation();
  const [pending, setPending] = useState<SetupOnboardingCatalogItem | null>(
    null,
  );
  const entries = [
    ...(model.catalog.data?.plugins ?? []),
    ...(model.catalog.data?.eggs ?? []),
  ].filter(
    (item) =>
      item.source === "OFFICIAL" ||
      (item.kind === "plugin" && item.source === "BUNDLED"),
  );
  const presentation = (item: SetupOnboardingCatalogItem) =>
    resolvePluginPresentation(
      item.id,
      i18n?.resolvedLanguage ?? i18n?.language ?? "en",
      item.presentation,
      item,
    );
  return (
    <section className="setup-card space-y-4">
      <h2>{t("catalogTitle")}</h2>
      <p className="text-sm text-text-secondary">{t("catalogHelp")}</p>
      {model.catalog.isPending ? (
        <p role="status">{t("loading")}</p>
      ) : model.catalog.isError || !!model.catalog.data?.errors.length ? (
        <p role="alert">{t("catalogUnavailable")}</p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {entries.map((item) => {
          const outcome = model.state.data?.items
            .slice()
            .reverse()
            .find((entry) => entry.kind === item.kind && entry.id === item.id);
          const uncertain =
            model.uncertain.includes(`${item.kind}:${item.id}`) && !outcome;
          const blocked =
            uncertain ||
            (!!outcome &&
              (["RUNNING", "UNKNOWN"].includes(outcome.status) ||
                (outcome.status === "SUCCEEDED" && item.state !== "DISABLED")));
          const display = presentation(item);
          const inspect =
            item.kind === "plugin" ? "/admin/plugins" : "/admin/eggs";
          return (
            <article
              key={`${item.kind}:${item.id}`}
              className="space-y-3 rounded-xl border border-border-subtle p-4"
            >
              <h3 className="font-semibold">{display.name}</h3>
              {display.description && (
                <p className="text-sm text-text-secondary">
                  {display.description}
                </p>
              )}
              <p className="flex flex-wrap gap-3 text-xs text-text-secondary">
                <span>{t(item.kind)}</span>
                <span>
                  {t("version")}: {item.version}
                </span>
                <span>{t(item.state)}</span>
              </p>
              <p className="break-all font-mono text-xs">{item.id}</p>
              {outcome && <p role="status">{t(outcome.status)}</p>}
              {(outcome?.status === "UNKNOWN" || uncertain) && (
                <p className="text-sm text-amber-300">{t("unknownHelp")}</p>
              )}
              {(uncertain ||
                outcome?.status === "UNKNOWN" ||
                outcome?.status === "RUNNING" ||
                item.state === "DISABLED") && (
                <Link className="text-sm text-primary underline" to={inspect}>
                  {t("inspectItem")}
                </Link>
              )}
              {["AVAILABLE", "DISABLED"].includes(item.state) && (
                <button
                  type="button"
                  className={setupButton}
                  disabled={model.busy || blocked}
                  onClick={() => setPending(item)}
                >
                  {t(
                    item.state === "DISABLED"
                      ? "enableItem"
                      : outcome?.status === "FAILED"
                        ? "retryItem"
                        : "installItem",
                  )}
                </button>
              )}
            </article>
          );
        })}
      </div>
      <Modal
        open={pending !== null}
        busy={model.busy}
        onClose={() => {
          if (!model.busy) setPending(null);
        }}
        title={t("confirmItem")}
      >
        {pending && (
          <div className="space-y-4">
            <p>{t("confirmItemHelp")}</p>
            <p className="font-semibold">{presentation(pending).name}</p>
            <dl className="space-y-2 text-sm">
              <div>
                <dt>{t("version")}</dt>
                <dd>{pending.version}</dd>
              </div>
              <div>
                <dt>{t("integrity")}</dt>
                <dd className="break-all font-mono">{pending.sha256}</dd>
              </div>
            </dl>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={model.busy}
                onClick={() => setPending(null)}
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={model.busy}
                className={setupButton}
                onClick={() => {
                  void model.install(pending).then(() => setPending(null));
                }}
              >
                {t("confirm")}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
