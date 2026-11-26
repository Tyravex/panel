import { useTranslation } from "react-i18next";
import { Paintbrush, RotateCcw, Save } from "lucide-react";
import { useAuthStore } from "@/app/store/auth.store";
import { useBrandingSettings } from "../hooks/useBrandingSettings";
import { useBrandingPreview } from "../hooks/useBrandingPreview";
import { BrandingImagePicker } from "./BrandingImagePicker";
import { BrandingPreview } from "./BrandingPreview";
import { BrandingNameFields } from "./BrandingNameFields";
import { BrandingBackgroundSettings } from "./BrandingBackgroundSettings";
import { BrandingFooterSettings } from "./BrandingFooterSettings";

export function BrandingSettingsCard({
  onDirtyChange,
}: {
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`adminSettings.branding.${key}`);
  const canManage = useAuthStore(
    (state) => !!state.user?.permissions?.includes("settings:manage"),
  );
  const form = useBrandingSettings(onDirtyChange);
  const logo = useBrandingPreview(
    form.images.logo,
    form.baseline?.logoUrl ?? null,
  );
  const icon = useBrandingPreview(
    form.images.icon,
    form.baseline?.iconUrl ?? null,
  );
  const disabled = !canManage || form.busy || !form.baseline;
  const background = useBrandingPreview(
    form.images.background,
    form.baseline?.loginBackgroundUrl ?? null,
  );

  return (
    <section className="space-y-6 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-3 text-primary">
          <Paintbrush size={22} aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-xl font-semibold">{tr("title")}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
            {tr("description")}
          </p>
        </div>
      </div>
      {form.error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-300"
        >
          {tr(form.error)}
        </p>
      )}
      {form.saved && (
        <p
          role="status"
          className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-300"
        >
          {tr("saved")}
        </p>
      )}
      {form.loading && <p role="status">{t("common.loading")}</p>}
      {!canManage && (
        <p className="text-sm text-text-secondary">{tr("readOnly")}</p>
      )}
      <div className="grid items-start gap-8 xl:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <BrandingNameFields
            name={form.name}
            shortName={form.shortName}
            disabled={disabled}
            setName={form.setName}
            setShortName={form.setShortName}
          />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <BrandingImagePicker
              kind="logo"
              choice={form.images.logo}
              preview={logo}
              disabled={disabled}
              onSelect={(file) => form.selectImage("logo", file)}
            />
            <BrandingImagePicker
              kind="icon"
              choice={form.images.icon}
              preview={icon}
              disabled={disabled}
              onSelect={(file) => form.selectImage("icon", file)}
            />
          </div>
          <BrandingBackgroundSettings
            choice={form.images.background}
            preview={background}
            dim={form.backgroundDim}
            disabled={disabled}
            onSelect={(file) => form.selectImage("background", file)}
            onDimChange={form.setBackgroundDim}
          />
          <BrandingFooterSettings
            links={form.footerLinks}
            disabled={disabled}
            onChange={form.setFooterLink}
            onRestore={form.restoreFooterLinks}
          />
        </div>
        <div className="min-w-0 xl:sticky xl:top-24">
          <BrandingPreview
            name={form.name}
            shortName={form.shortName}
            logo={logo}
            icon={icon}
            background={background}
            dim={form.backgroundDim}
            footerLinks={form.footerLinks}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-3 border-t border-border-subtle pt-5">
        <button
          type="button"
          disabled={disabled || !form.dirty || !form.name.trim()}
          onClick={() => void form.save()}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
        >
          <Save size={16} aria-hidden="true" />
          {t(form.busy ? "common.saving" : "common.save")}
        </button>
        <button
          type="button"
          disabled={form.busy || !form.dirty}
          onClick={form.discard}
          className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-3 text-sm disabled:opacity-40"
        >
          <RotateCcw size={15} aria-hidden="true" />
          {tr("discard")}
        </button>
      </div>
    </section>
  );
}
