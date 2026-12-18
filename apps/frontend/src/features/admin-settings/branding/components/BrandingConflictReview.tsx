import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formStyles } from "@/shared/ui/form/styles";
import type { useBrandingSettings } from "../hooks/useBrandingSettings";
import type {
  BrandingConflictChoices,
  BrandingDraftField,
} from "../lib/brandingDraftMerge";

export function BrandingConflictReview({
  form,
}: {
  form: ReturnType<typeof useBrandingSettings>;
}) {
  const { t } = useTranslation();
  const [choices, setChoices] = useState<BrandingConflictChoices>({});
  const tr = (key: string) => t(`adminSettings.branding.conflictReview.${key}`);
  const describe = (field: BrandingDraftField, side: "local" | "remote") => {
    const remote = form.remote;
    if (!remote) return "";
    switch (field) {
      case "name":
        return side === "local" ? form.name : remote.panelName;
      case "shortName":
        return (side === "local" ? form.shortName : remote.shortName) || "—";
      case "backgroundDim":
        return `${side === "local" ? form.backgroundDim : remote.loginBackgroundDim}%`;
      case "footerLinks":
        return (
          (side === "local" ? form.footerLinks : remote.footerLinks)
            .map((link) => `${link.kind}: ${link.url}`)
            .join("\n") || "—"
        );
      default: {
        const choice = form.images[field];
        if (side === "local")
          return choice instanceof File
            ? choice.name
            : choice === null
              ? tr("defaultImage")
              : "—";
        return (
          {
            logo: remote.logoHash,
            icon: remote.iconHash,
            background: remote.loginBackgroundHash,
          }[field] ?? tr("defaultImage")
        );
      }
    }
  };
  if (!form.remote && form.error !== "conflict" && !form.rebased) return null;
  return (
    <section
      className="space-y-3 rounded-xl border border-status-warning/30 bg-status-warning/5 p-4"
      aria-label={tr("title")}
    >
      <h3 className="font-semibold">
        {tr(form.rebased ? "rebased" : "title")}
      </h3>
      <p className="text-sm text-text-secondary">
        {tr(form.rebased ? "rebasedHelp" : "help")}
      </p>
      {!form.rebased && !form.remote && (
        <button
          type="button"
          className={formStyles.secondary}
          disabled={form.busy}
          onClick={() => void form.reloadConflict()}
        >
          {tr("reload")}
        </button>
      )}
      {form.remote && (
        <>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">{tr("serverName")}</dt>
              <dd className="break-words">{form.remote.panelName}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">{tr("serverDate")}</dt>
              <dd className="break-words">{form.remote.updatedAt ?? "—"}</dd>
            </div>
          </dl>
          {form.conflicts.length === 0 && (
            <p className="text-sm">{tr("noOverlap")}</p>
          )}
          {form.conflicts.map((field) => (
            <fieldset
              key={field}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-border-subtle p-3"
            >
              <legend className="px-1 text-sm font-medium">
                {tr(`fields.${field}`)}
              </legend>
              {(["local", "remote"] as const).map((value) => (
                <label
                  key={value}
                  className="flex min-w-0 flex-1 items-start gap-2 text-sm"
                >
                  <input
                    type="radio"
                    name={`branding-conflict-${field}`}
                    checked={choices[field] === value}
                    onChange={() =>
                      setChoices((current) => ({ ...current, [field]: value }))
                    }
                    disabled={form.busy}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{tr(value)}</span>
                    <span className="block whitespace-pre-wrap break-all text-xs text-text-secondary">
                      {describe(field, value)}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          <button
            type="button"
            className={formStyles.secondary}
            disabled={
              form.busy || form.conflicts.some((field) => !choices[field])
            }
            onClick={() => {
              form.acceptConflict(choices);
              setChoices({});
            }}
          >
            {tr("apply")}
          </button>
        </>
      )}
    </section>
  );
}
