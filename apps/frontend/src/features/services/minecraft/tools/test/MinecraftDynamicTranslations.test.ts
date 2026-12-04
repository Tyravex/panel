import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";
import {
  MINECRAFT_TOOL_WRITES,
  RBAC_V2_PERMISSION_GROUPS,
  SERVICE_PERMISSIONS,
  SERVICE_PERMISSION_PRESETS,
} from "@shared/types";
import plServices from "@/shared/i18n/locales/pl/services.json";
import enServices from "@/shared/i18n/locales/en/services.json";
import plMembers from "@/shared/i18n/locales/pl/serviceMembers.json";
import enMembers from "@/shared/i18n/locales/en/serviceMembers.json";
import plRoles from "@/shared/i18n/locales/pl/adminRoles.json";
import enRoles from "@/shared/i18n/locales/en/adminRoles.json";

// API-driven names are strings, so static translation-call analysis cannot enumerate them.
const properties = [
  "motd",
  "gamemode",
  "difficulty",
  "pvp",
  "allow-flight",
  "hardcore",
  "spawn-monsters",
  "generate-structures",
  "white-list",
  "enforce-whitelist",
  "max-players",
  "player-idle-timeout",
  "view-distance",
  "simulation-distance",
  "spawn-protection",
  "allow-nether",
  "spawn-animals",
  "spawn-npcs",
  "force-gamemode",
  "enable-command-block",
  "allow-cheats",
  "pause-when-empty-seconds",
  "max-tick-time",
  "max-chained-neighbor-updates",
  "entity-broadcast-range-percentage",
  "sync-chunk-writes",
  "use-native-transport",
  "rate-limit",
  "network-compression-threshold",
  "max-world-size",
  "function-permission-level",
  "hide-online-players",
  "enforce-secure-profile",
  "require-resource-pack",
  "resource-pack",
  "resource-pack-sha1",
  "resource-pack-prompt",
];
const keys = [
  ...SERVICE_PERMISSIONS.flatMap((permission) => [
    `serviceMembers.permissions.${permission.replaceAll(":", "_")}`,
    `serviceMembers.groups.${permission === "service:view" ? "overview" : permission.split(":")[1]}`,
  ]),
  ...Object.keys(SERVICE_PERMISSION_PRESETS).map(
    (preset) => `serviceMembers.presets.${preset}`,
  ),
  ...Object.entries(RBAC_V2_PERMISSION_GROUPS).flatMap(
    ([group, permissions]) => [
      `adminRoles.permissionGroups.${group}`,
      ...permissions.flatMap((permission) => [
        `adminRoles.permissionLabels.${permission.replaceAll(":", "_")}`,
        `adminRoles.permissionDescriptions.${permission.replaceAll(":", "_")}`,
      ]),
    ],
  ),
  ...properties.flatMap((property) => [
    `services.minecraftTools.fields.${property}`,
    `services.minecraftTools.fieldHelp.${property}`,
  ]),
  ...[
    "survival",
    "creative",
    "adventure",
    "spectator",
    "peaceful",
    "easy",
    "normal",
    "hard",
    "1",
    "2",
    "3",
    "4",
  ].map((option) => `services.minecraftTools.options.${option}`),
  ...MINECRAFT_TOOL_WRITES.map(
    (operation) => `services.minecraftTools.operationLabels.${operation}`,
  ),
  ...[
    "MC_EXTENSION_REDIRECT_DENIED",
    "MC_EXTENSION_PLAN_INVALID",
    "MC_STATUS_INVALID",
    "MC_STATUS_UNAVAILABLE",
    "MC_RCON_INVALID",
  ].map((code) => `services.minecraftTools.errors.${code}`),
  ...[
    "SOFTWARE_BACKUP_INCOMPLETE",
    "SOFTWARE_BACKUP_SCOPE_MISMATCH",
    "SOFTWARE_METADATA_LIMIT",
    "SOFTWARE_STAGE_EXISTS",
    "SOFTWARE_ARTIFACT_REQUIRED",
    "SOFTWARE_OPERATION_UNSUPPORTED",
  ].map((code) => `services.software.errors.${code}`),
  "services.software.phases.APPROVED",
];

describe("dynamic service and Minecraft translation contracts", () => {
  it.each(["pl", "en"])(
    "resolves API keys and catalogs without an English fallback in %s",
    async (lng) => {
      const i18n = createInstance();
      await i18n.init({
        lng,
        fallbackLng: false,
        resources: {
          pl: { translation: { ...plServices, ...plMembers, ...plRoles } },
          en: { translation: { ...enServices, ...enMembers, ...enRoles } },
        },
      });
      const missing = [...new Set(keys)].filter(
        (key) => !i18n.exists(key) || typeof i18n.t(key) !== "string",
      );
      expect(missing).toEqual([]);
    },
  );
});
