import { NotificationChannelSettings } from "./preferences/NotificationChannelSettings";
import { NotificationCategorySettings } from "./preferences/NotificationCategorySettings";
import { Bell, RotateCcw, Save } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { formStyles } from "@/shared/ui/form/styles";
import { useNotificationPreferenceForm } from "../hooks/useNotificationPreferenceForm";
import { NotificationPresets } from "./experience/NotificationPresets";
import { NotificationQuietHours } from "./experience/NotificationQuietHours";
import { NotificationSoundSettings } from "./experience/NotificationSoundSettings";
import { NotificationPreview } from "./experience/NotificationPreview";

export function NotificationPreferenceEditor({
  serviceId,
  administrative = false,
}: {
  serviceId?: string;
  administrative?: boolean;
}) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`userSettings.notificationPreferences.${key}`);
  const form = useNotificationPreferenceForm(serviceId, administrative);
  const disabled = form.loading || form.busy || (!!serviceId && form.inherit);
  const draft = form.draft;
  const [tab, setTab] = useState("general");
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className={`${formStyles.section} min-w-0`}>
        <header className="space-y-1">
          <h2 className="flex items-center gap-2 font-semibold">
            <Bell size={17} aria-hidden="true" />
            {tr(
              administrative
                ? "management.adminTitle"
                : serviceId
                  ? "serviceTitle"
                  : "title",
            )}
          </h2>
          <p className="text-sm text-text-secondary">
            {tr(serviceId ? "serviceHelp" : "help")}
          </p>
        </header>
        <p className="rounded-xl border border-border-subtle bg-background/40 p-3 text-xs leading-5 text-text-secondary">
          {tr("historyHelp")}
        </p>
        <nav
          className="flex flex-wrap gap-1 border-b border-border-subtle pb-2"
          aria-label={tr("management.tabsLabel")}
        >
          {(administrative
            ? ["general", "channels", "sound", "privacy"]
            : ["general", "categories", "channels", "sound", "privacy"]
          ).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-2 text-xs ${tab === id ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5"}`}
            >
              {tr(
                administrative && id === "general"
                  ? "management.subscriptions"
                  : `management.tabs.${id}`,
              )}
            </button>
          ))}
        </nav>
        {form.loading && <p role="status">{t("common.loading")}</p>}
        {form.error && (
          <div role="alert" className="space-y-2 text-sm text-status-danger">
            <p>{tr(form.error)}</p>
            <button
              type="button"
              className={formStyles.secondary}
              disabled={form.busy}
              onClick={() =>
                form.error === "saveFailed" ? void form.save() : form.reload()
              }
            >
              {tr(form.error === "conflict" ? "reloadDiscard" : "retry")}
            </button>
          </div>
        )}
        {draft && (
          <>
            {tab === "general" && (
              <>
                <NotificationPresets
                  value={draft}
                  disabled={disabled}
                  onChange={form.update}
                />
                {serviceId && (
                  <label className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.inherit}
                      disabled={form.loading || form.busy}
                      onChange={(event) =>
                        form.setInherit(event.target.checked)
                      }
                      className="mt-0.5 accent-primary"
                    />
                    <span>
                      <span className="block font-medium">{tr("inherit")}</span>
                      <span className="text-xs text-text-secondary">
                        {tr("inheritHelp")}
                      </span>
                    </span>
                  </label>
                )}
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.showSuccess}
                    disabled={disabled}
                    onChange={(event) =>
                      form.update({
                        ...draft,
                        showSuccess: event.target.checked,
                        severities: {
                          ...draft.severities,
                          success: event.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 accent-primary"
                  />
                  <span>
                    <span className="block font-medium">
                      {tr("showSuccess")}
                    </span>
                    <span className="text-xs text-text-secondary">
                      {tr("showSuccessHelp")}
                    </span>
                  </span>
                </label>
                <fieldset disabled={disabled} className="space-y-2">
                  <legend className="mb-1 text-sm font-medium">
                    {tr("experience.severity.title")}
                  </legend>
                  <div className="flex flex-wrap gap-4">
                    {(["info", "warning", "error", "critical"] as const).map(
                      (severity) => (
                        <label
                          key={severity}
                          className="inline-flex items-center gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={draft.severities[severity]}
                            onChange={(event) =>
                              form.update({
                                ...draft,
                                severities: {
                                  ...draft.severities,
                                  [severity]: event.target.checked,
                                },
                              })
                            }
                            className="accent-primary"
                          />
                          {t(`Navbar.Notifications.filter_${severity}`)}
                        </label>
                      ),
                    )}
                  </div>
                </fieldset>
              </>
            )}
            {(tab === "categories" ||
              (administrative && tab === "general")) && (
              <NotificationCategorySettings
                draft={draft}
                disabled={disabled}
                onChange={form.update}
                administrative={administrative}
              />
            )}
            {tab === "channels" && (
              <NotificationChannelSettings
                draft={draft}
                disabled={disabled}
                onChange={form.update}
                administrative={administrative}
              />
            )}
            {tab === "sound" && (
              <>
                <NotificationSoundSettings
                  value={draft}
                  disabled={disabled}
                  onChange={form.update}
                />
                <NotificationQuietHours
                  value={draft}
                  disabled={disabled}
                  onChange={form.update}
                />
              </>
            )}
            {tab === "privacy" && (
              <div className="space-y-3">
                <label className="flex items-start gap-2 rounded-xl border border-border-subtle p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.hideContent}
                    disabled={disabled}
                    onChange={(event) =>
                      form.update({
                        ...draft,
                        hideContent: event.target.checked,
                      })
                    }
                    className="mt-0.5 accent-primary"
                  />
                  <span>
                    <span className="block font-medium">
                      {tr("experience.privacy.title")}
                    </span>
                    <span className="text-xs text-text-secondary">
                      {tr("experience.privacy.help")}
                    </span>
                  </span>
                </label>
                {(["hideServiceName", "hideTechnicalDetails"] as const).map(
                  (field) => (
                    <label
                      key={field}
                      className="flex items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={draft[field]}
                        disabled={disabled}
                        onChange={(event) =>
                          form.update({
                            ...draft,
                            [field]: event.target.checked,
                          })
                        }
                        className="accent-primary"
                      />
                      {tr(`management.${field}`)}
                    </label>
                  ),
                )}
              </div>
            )}
          </>
        )}
        {form.saved && (
          <p role="status" className="text-sm text-status-success">
            {tr("saved")}
          </p>
        )}
        <footer
          className={`flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3 ${form.dirty ? "sticky bottom-3 z-20 rounded-xl border bg-surface p-3 shadow-lg" : ""}`}
        >
          <span className="text-xs text-text-secondary">
            {tr(form.dirty ? "unsaved" : "unchanged")}
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={formStyles.secondary}
              disabled={!form.dirty || form.busy}
              onClick={form.discard}
            >
              <RotateCcw size={14} aria-hidden="true" />
              {tr("discard")}
            </button>
            <button
              type="button"
              className={formStyles.primary}
              disabled={!form.dirty || form.busy || form.loading}
              onClick={() => void form.save()}
            >
              <Save size={14} aria-hidden="true" />
              {t(form.busy ? "common.saving" : "common.save")}
            </button>
          </div>
        </footer>
        <Link
          to={administrative ? "/admin/notifications" : "/notifications"}
          className="inline-block text-sm text-primary"
        >
          {tr("openHistory")}
        </Link>
      </section>
      <NotificationPreview value={draft} />
    </div>
  );
}
