export interface PanelUpdatePluginConflict {
  id: string;
  name: string;
  installedVersion: string;
  targetVersion: string | null;
  reason: "PLUGIN_MISSING" | "VERSION_UNSUPPORTED";
}

/** Only bounded public plugin facts may cross the updater/API boundary. */
export function readPanelUpdatePluginConflicts(
  value: unknown,
): PanelUpdatePluginConflict[] {
  if (!Array.isArray(value)) return [];
  const version = /^\d{1,9}\.\d{1,9}\.\d{1,9}(?:-[0-9A-Za-z.-]{1,80})?$/;
  return value.slice(0, 100).flatMap((raw: unknown) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    if (
      typeof item.id !== "string" ||
      !/^[a-z0-9][a-z0-9.-]{0,100}$/.test(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      item.name.length > 120 ||
      /[\x00-\x1f\x7f]/.test(item.name) ||
      typeof item.installedVersion !== "string" ||
      !version.test(item.installedVersion) ||
      (item.targetVersion !== null &&
        (typeof item.targetVersion !== "string" ||
          !version.test(item.targetVersion))) ||
      typeof item.reason !== "string" ||
      !["PLUGIN_MISSING", "VERSION_UNSUPPORTED"].includes(item.reason)
    )
      return [];
    return [
      {
        id: item.id,
        name: item.name,
        installedVersion: item.installedVersion,
        targetVersion: item.targetVersion as string | null,
        reason: item.reason as PanelUpdatePluginConflict["reason"],
      },
    ];
  });
}
