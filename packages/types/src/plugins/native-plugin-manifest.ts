import type { FunctionalPluginManifest } from "./functional-plugin.types";
import {
  copyPluginPresentation,
  isPluginPresentation,
} from "./plugin-presentation.types";

const technicalFields = [
  "schemaVersion",
  "compatibility",
  "id",
  "version",
  "type",
  "runtime",
  "translations",
  "database",
  "permissions",
  "roleTemplates",
  "compatibleInstalledVersions",
] as const;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const version = (value: unknown): value is string =>
  typeof value === "string" && /^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(value);
const strings = (
  value: unknown,
  limit: number,
  pattern: RegExp,
): value is string[] =>
  Array.isArray(value) &&
  value.length <= limit &&
  value.every(
    (item: unknown) => typeof item === "string" && pattern.test(item),
  ) &&
  new Set(value).size === value.length;
const exactKeys = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).every((key) => keys.includes(key));

function validCapabilities(raw: Record<string, unknown>): boolean {
  if (
    raw.schemaVersion !== 1 ||
    !record(raw.compatibility) ||
    !exactKeys(raw.compatibility, ["pluginApiVersion", "minimumPanelVersion"]) ||
    raw.compatibility.pluginApiVersion !== 1 ||
    !version(raw.compatibility.minimumPanelVersion) ||
    typeof raw.id !== "string" ||
    raw.id.length > 100 ||
    !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(raw.id) ||
    !version(raw.version) ||
    raw.type !== "integration" ||
    raw.runtime !== "native" ||
    !record(raw.translations) ||
    !exactKeys(raw.translations, [
      "namespace",
      "defaultLanguage",
      "languages",
    ]) ||
    raw.translations.namespace !== `plugin.${raw.id}` ||
    raw.translations.defaultLanguage !== "en" ||
    !strings(
      raw.translations.languages,
      20,
      /^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/,
    ) ||
    !raw.translations.languages.includes("en") ||
    !record(raw.database) ||
    !exactKeys(raw.database, ["schema", "migrations"]) ||
    typeof raw.database.schema !== "string" ||
    !/^plugin_[a-z][a-z0-9_]{0,55}$/.test(raw.database.schema) ||
    !strings(raw.database.migrations, 64, /^[a-z0-9][a-z0-9_-]{0,100}$/) ||
    !raw.database.migrations.length ||
    !strings(
      raw.permissions,
      128,
      /^[a-z0-9][a-z0-9-]{0,60}(?::[a-z0-9][a-z0-9-]{0,60})+$/,
    )
  )
    return false;
  if (
    raw.compatibleInstalledVersions !== undefined &&
    (!strings(
      raw.compatibleInstalledVersions,
      20,
      /^\d{1,9}\.\d{1,9}\.\d{1,9}$/,
    ) ||
      raw.compatibleInstalledVersions.includes(raw.version))
  )
    return false;
  if (raw.roleTemplates !== undefined) {
    if (!Array.isArray(raw.roleTemplates) || raw.roleTemplates.length > 20)
      return false;
    const names = new Set<string>();
    for (const role of raw.roleTemplates) {
      if (
        !record(role) ||
        !exactKeys(role, ["name", "permissions"]) ||
        typeof role.name !== "string" ||
        !role.name.trim() ||
        role.name.length > 80 ||
        /[\u0000-\u001f\u007f]/.test(role.name) ||
        names.has(role.name) ||
        !strings(
          role.permissions,
          128,
          /^[a-z0-9][a-z0-9-]{0,60}(?::[a-z0-9][a-z0-9-]{0,60})+$/,
        ) ||
        !role.permissions.every((permission) =>
          (raw.permissions as string[]).includes(permission),
        )
      )
        return false;
      names.add(role.name);
    }
  }
  return true;
}

/** Display text belongs to the plugin; executable capabilities must match host-reviewed contracts. */
export function parseNativePluginManifest(
  value: unknown,
  expected?: FunctionalPluginManifest,
): FunctionalPluginManifest & { name: string; description: string } {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid native plugin manifest");
  const raw = value as Record<string, unknown>;
  if (
    Object.keys(raw).some(
      (key) =>
        ![...technicalFields, "name", "description", "presentation"].includes(
          key,
        ),
    ) ||
    !validCapabilities(raw) ||
    (expected &&
      technicalFields.some(
        (key) => JSON.stringify(raw[key]) !== JSON.stringify(expected[key]),
      )) ||
    !isPluginPresentation(raw.presentation) ||
    raw.name !== raw.presentation.locales.en.name ||
    raw.description !== raw.presentation.locales.en.description
  )
    throw new Error("Invalid native plugin manifest");
  const presentation = copyPluginPresentation(raw.presentation);
  return {
    ...(expected ??
      (Object.fromEntries(
        technicalFields
          .filter((key) => raw[key] !== undefined)
          .map((key) => [key, raw[key]]),
      ) as unknown as FunctionalPluginManifest)),
    name: presentation.locales.en.name,
    description: presentation.locales.en.description,
    presentation,
  };
}
