import {
  Image,
  Link2,
  Paintbrush,
  RotateCcw,
  Save,
  History,
  HardDrive,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { formStyles } from "@/shared/ui/form/styles";
import type { useBrandingSettings } from "../hooks/useBrandingSettings";
import { BrandingImagePicker } from "./BrandingImagePicker";
import { BrandingPreview } from "./BrandingPreview";
import { BrandingSummary } from "./BrandingSummary";
import { BrandingNameFields } from "./BrandingNameFields";
import { BrandingBackgroundSettings } from "./BrandingBackgroundSettings";
import { BrandingFooterSettings } from "./BrandingFooterSettings";
import { BrandingSection } from "./BrandingSection";
import { BrandingDisclosure } from "./BrandingDisclosure";
import { PersonalizationThemesCard } from "../../personalization/PersonalizationThemesCard";
import { BrandingConflictReview } from "./BrandingConflictReview";
import { BrandingHistory } from "./BrandingHistory";
import { BrandingStorage } from "./BrandingStorage";
import { useAuthStore } from "@/shared/session/model/auth.store";

export function BrandingWorkspace({
  form,
  logo,
  icon,
  background,
  disabled,
}: {
  form: ReturnType<typeof useBrandingSettings>;
  logo: string | null;
  icon: string | null;
  background: string | null;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const identity = useAuthStore(
    (state) => `${state.user?.id ?? "guest"}:${state.sessionVersion}`,
  );
  const canManage = useAuthStore(
    (state) => !!state.user?.permissions?.includes("settings:manage"),
  );
  const tr = (key: string) => t(`adminSettings.branding.${key}`);
  return (
    <div className="space-y-4">
      {form.error && (
        <p
          role="alert"
          className="rounded-xl border border-status-danger/25 bg-status-danger/5 p-3 text-sm text-status-danger"
        >
          {tr(form.error)}
        </p>
      )}
      {form.saved && (
        <p
          role="status"
          className="rounded-xl border border-status-success/25 bg-status-success/5 p-3 text-sm text-status-success"
        >
          {tr("saved")}
        </p>
      )}
      {form.loading && <p role="status">{t("common.loading")}</p>}
      <BrandingConflictReview
        key={`${identity}:${form.remote?.updatedAt ?? "draft"}`}
        form={form}
      />
      {disabled && !form.loading && !form.busy && form.baseline && (
        <p className="text-sm text-text-secondary">{tr("readOnly")}</p>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <BrandingSection
            icon={Paintbrush}
            title={t("adminSettings.personalization.editor.identity")}
            description={tr("description")}
          >
            <BrandingNameFields
              name={form.name}
              shortName={form.shortName}
              disabled={disabled}
              setName={form.setName}
              setShortName={form.setShortName}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <BrandingImagePicker
                kind="logo"
                choice={form.images.logo}
                preview={logo}
                disabled={disabled}
                onSelect={(file) => form.selectImage("logo", file)}
                compact
              />
              <BrandingImagePicker
                kind="icon"
                choice={form.images.icon}
                preview={icon}
                disabled={disabled}
                onSelect={(file) => form.selectImage("icon", file)}
                compact
              />
            </div>
          </BrandingSection>
          <PersonalizationThemesCard />
          <BrandingDisclosure icon={Image} title={tr("background")}>
            <BrandingBackgroundSettings
              embedded
              choice={form.images.background}
              preview={background}
              dim={form.backgroundDim}
              disabled={disabled}
              onSelect={(file) => form.selectImage("background", file)}
              onDimChange={form.setBackgroundDim}
            />
          </BrandingDisclosure>
          <BrandingDisclosure icon={Link2} title={tr("footerTitle")}>
            <BrandingFooterSettings
              embedded
              links={form.footerLinks}
              disabled={disabled}
              onChange={form.setFooterLink}
              onRestore={form.restoreFooterLinks}
            />
          </BrandingDisclosure>
          <BrandingDisclosure icon={History} title={tr("history.title")} lazy>
            <BrandingHistory key={identity} form={form} canManage={canManage} />
          </BrandingDisclosure>
          <BrandingDisclosure icon={HardDrive} title={tr("storage.title")} lazy>
            <BrandingStorage key={identity} disabled={disabled} />
          </BrandingDisclosure>
        </div>
        <aside className="min-w-0 space-y-4 xl:sticky xl:top-20">
          <BrandingPreview
            name={form.name}
            shortName={form.shortName}
            logo={logo}
            icon={icon}
            background={background}
            dim={form.backgroundDim}
            footerLinks={form.footerLinks}
          />
          <BrandingSummary
            name={form.name}
            shortName={form.shortName}
            logo={logo}
            icon={icon}
            background={background}
            dim={form.backgroundDim}
            links={form.footerLinks}
            dirty={form.dirty}
          />
        </aside>
      </div>
      <footer
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-3 ${form.dirty ? "sticky bottom-3 z-20 shadow-lg" : ""}`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={form.restoreDefaults}
          className={formStyles.secondary}
        >
          <RotateCcw size={14} aria-hidden="true" />
          {t("adminSettings.personalization.editor.useDefaults")}
        </button>
        <div className="flex flex-wrap gap-2">
          {form.dirty && (
            <button
              type="button"
              disabled={form.busy}
              onClick={form.discard}
              className={formStyles.secondary}
            >
              {tr("discard")}
            </button>
          )}
          <button
            type="button"
            disabled={
              disabled || !!form.remote || !form.dirty || !form.name.trim()
            }
            onClick={() => void form.save()}
            className={formStyles.primary}
          >
            <Save size={16} aria-hidden="true" />
            {t(form.busy ? "common.saving" : "common.save")}
          </button>
        </div>
      </footer>
    </div>
  );
}
