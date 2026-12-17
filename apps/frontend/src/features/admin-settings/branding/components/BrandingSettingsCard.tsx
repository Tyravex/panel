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
import { formStyles } from "@/shared/ui/form/styles";
import { settingsStyles } from "../../components/settingsStyles";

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
    <section className={`space-y-4 ${settingsStyles.card}`}>
      <div className="flex items-start gap-3">
        <div className={settingsStyles.icon}>
          <Paintbrush size={20} aria-hidden="true" />
        </div>
        <div>
          <h2 className={settingsStyles.title}>{tr("title")}</h2>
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
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="min-w-0 space-y-4">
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
      <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
        <button
          type="button"
          disabled={disabled || !form.dirty || !form.name.trim()}
          onClick={() => void form.save()}
          className={formStyles.primary}
        >
          <Save size={16} aria-hidden="true" />
          {t(form.busy ? "common.saving" : "common.save")}
        </button>
        <button
          type="button"
          disabled={form.busy || !form.dirty}
          onClick={form.discard}
          className={formStyles.secondary}
        >
          <RotateCcw size={15} aria-hidden="true" />
          {tr("discard")}
        </button>
      </div>
    </section>
  );
}
