import {
  DEFAULT_CONFIGURATION,
  CONFIGURATION_PERMISSIONS,
  type ConfigurationSection,
} from "@shared/types";
import {
  brandingSettingsPath,
  defaultRoleSettingsPath,
  usersSettingsPath,
} from "../../config/settingsNavigation";
import {
  configurationEditPath,
  securityViewFields,
  type SecurityView,
} from "../../system/config/configurationViews";
export type SettingsSearchEntry = {
  id: string;
  labelKey: string;
  sectionKey: string;
  path: string;
  permission: string;
};
const sections = [
  "security",
  "maintenance",
  "mail",
  "backups",
  "alerts",
  "operations",
  "resources",
] as const;
/** Index only field metadata, never live configuration values or credentials. */
export const settingsCatalog: readonly SettingsSearchEntry[] = [
  ...sections.flatMap((section) =>
    Object.keys(DEFAULT_CONFIGURATION[section])
      .filter((field) => field !== "mfaRequiredSince")
      .map((field) => {
        const view =
          section === "security"
            ? (Object.entries(securityViewFields).find(([, fields]) =>
                fields.includes(field),
              )?.[0] as SecurityView | undefined)
            : undefined;
        return {
          id: `${section}.${field}`,
          labelKey: `adminSettings.configuration.fields.${field}`,
          sectionKey: `adminSettings.configuration.sections.${section}`,
          path: `${configurationEditPath(section as ConfigurationSection, view)}?field=${encodeURIComponent(field)}`,
          permission: CONFIGURATION_PERMISSIONS[section].read,
        };
      }),
  ),
  {
    id: "registration",
    labelKey: "adminSettings.registrationTitle",
    sectionKey: "adminSettings.workspace.tabs.accounts",
    path: usersSettingsPath,
    permission: "settings:read",
  },
  {
    id: "default-role",
    labelKey: "adminSettings.defaultRoleTitle",
    sectionKey: "adminSettings.workspace.tabs.accounts",
    path: defaultRoleSettingsPath,
    permission: "settings:read",
  },
  ...["name", "shortName", "logo", "icon", "background", "footerTitle"].map(
    (field) => ({
      id: `branding.${field}`,
      labelKey: `adminSettings.branding.${field}`,
      sectionKey: "adminSettings.tabs.personalization",
      path: brandingSettingsPath,
      permission: "settings:read",
    }),
  ),
];
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replaceAll("ł", "l")
    .trim();
export function searchSettings(
  query: string,
  permissions: readonly string[],
  translate: (key: string) => string,
): SettingsSearchEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return settingsCatalog
    .filter(
      (entry) =>
        permissions.includes(entry.permission) &&
        words.every((word) =>
          normalize(
            `${translate(entry.labelKey)} ${translate(entry.sectionKey)} ${entry.id}`,
          ).includes(word),
        ),
    )
    .slice(0, 12);
}
