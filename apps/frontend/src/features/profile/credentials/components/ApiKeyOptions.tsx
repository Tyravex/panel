import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ACCOUNT_API_SCOPES, type AccountApiScope } from "@shared/types";
import type { ServiceChoice } from "../api/accountCredentials.api";
import { apiScopeLabels, apiScopePermission } from "../config/apiScopes";
import { formStyles } from "@/shared/ui/form/styles";
export function ApiKeyOptions({
  scopes,
  onScopes,
  serviceIds,
  onServices,
  services,
  expiresAt,
  onExpiry,
}: {
  scopes: AccountApiScope[];
  onScopes: (value: AccountApiScope[]) => void;
  serviceIds: string[];
  onServices: (value: string[]) => void;
  services: ServiceChoice[];
  expiresAt: string;
  onExpiry: (value: string) => void;
}) {
  const { t } = useTranslation();
  const expiryId = useId();
  return (
    <>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-medium">
          {t("profile.account.scopes")}
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ACCOUNT_API_SCOPES.map((scope) => (
            <label
              key={scope}
              className="flex items-center gap-2 rounded-xl border border-border-subtle px-3 py-2"
            >
              <input
                type="checkbox"
                checked={scopes.includes(scope)}
                onChange={(event) =>
                  onScopes(
                    event.target.checked
                      ? [...scopes, scope]
                      : scopes.filter((value) => value !== scope),
                  )
                }
              />
              <span>
                {t(`profile.account.scopesLabels.${apiScopeLabels[scope]}`)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-medium">
          {t("profile.account.services")}
        </legend>
        <p className="text-xs leading-5 text-text-secondary">
          {t("profile.account.servicesHelp")}
        </p>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {services.map((service) => {
            const allowed = [
              "service:view",
              ...scopes.map(apiScopePermission),
            ].every((permission) => service.permissions.includes(permission));
            return (
              <label
                key={service.id}
                className={`flex items-center gap-2 rounded-xl border border-border-subtle px-3 py-2 ${allowed ? "" : "opacity-50"}`}
              >
                <input
                  type="checkbox"
                  disabled={!allowed && !serviceIds.includes(service.id)}
                  checked={serviceIds.includes(service.id)}
                  onChange={(event) =>
                    onServices(
                      event.target.checked
                        ? [...serviceIds, service.id]
                        : serviceIds.filter((id) => id !== service.id),
                    )
                  }
                />
                <span className="min-w-0 break-words">
                  {service.name}
                  {!allowed && (
                    <span className="block text-xs text-text-secondary">
                      {t("profile.account.errors.permissions")}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        {!services.length && (
          <p className="text-sm text-text-secondary">
            {t("profile.account.noServices")}
          </p>
        )}
      </fieldset>
      <div className="block max-w-sm space-y-2 text-sm">
        <label htmlFor={expiryId}>{t("profile.account.expiresAt")}</label>
        <input
          id={expiryId}
          aria-describedby={`${expiryId}-help`}
          type="datetime-local"
          required
          value={expiresAt}
          onChange={(event) => onExpiry(event.target.value)}
          className={formStyles.input}
        />
        <span
          id={`${expiryId}-help`}
          className="block text-xs text-text-secondary"
        >
          {t("profile.account.expiryHelp")}
        </span>
      </div>
    </>
  );
}
