export const PLUGIN_API_VERSION = 1;

export interface PluginCompatibility {
  pluginApiVersion: number;
  minimumPanelVersion: string;
}

export interface PluginHostVersion {
  pluginApiVersion: number;
  panelVersion: string;
}

export type PluginCompatibilityCode =
  | "SUPPORTED"
  | "LEGACY"
  | "INVALID"
  | "API_MISMATCH"
  | "PANEL_VERSION_UNKNOWN"
  | "PANEL_TOO_OLD";

export interface PluginCompatibilityResult {
  compatible: boolean;
  code: PluginCompatibilityCode;
}

const stableVersion = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Compatibility declarations are data, and cannot register code or grant permissions. */
export function isPluginCompatibility(value: unknown): value is PluginCompatibility {
  return isRecord(value) &&
    Object.keys(value).length === 2 &&
    Number.isSafeInteger(value.pluginApiVersion) &&
    Number(value.pluginApiVersion) >= 1 && Number(value.pluginApiVersion) <= 1000 &&
    typeof value.minimumPanelVersion === "string" && stableVersion.test(value.minimumPanelVersion);
}

/** An unversioned development build only satisfies the explicit no-minimum baseline. */
export function resolvePluginCompatibility(
  declaration: PluginCompatibility | undefined,
  host: PluginHostVersion,
): PluginCompatibilityResult {
  if (!Number.isSafeInteger(host.pluginApiVersion) || host.pluginApiVersion < 1)
    return { compatible: false, code: "INVALID" };
  if (declaration === undefined) return { compatible: true, code: "LEGACY" };
  if (!isPluginCompatibility(declaration)) return { compatible: false, code: "INVALID" };
  if (declaration.pluginApiVersion !== host.pluginApiVersion)
    return { compatible: false, code: "API_MISMATCH" };
  if (declaration.minimumPanelVersion === "0.0.0") return { compatible: true, code: "SUPPORTED" };
  if (typeof host.panelVersion !== "string") return { compatible: false, code: "PANEL_VERSION_UNKNOWN" };
  const current = stableVersion.exec(host.panelVersion);
  if (!current) return { compatible: false, code: "PANEL_VERSION_UNKNOWN" };
  const required = stableVersion.exec(declaration.minimumPanelVersion)!;
  for (let index = 1; index <= 3; index++) {
    if (Number(current[index]) > Number(required[index])) return { compatible: true, code: "SUPPORTED" };
    if (Number(current[index]) < Number(required[index])) return { compatible: false, code: "PANEL_TOO_OLD" };
  }
  return { compatible: true, code: "SUPPORTED" };
}
