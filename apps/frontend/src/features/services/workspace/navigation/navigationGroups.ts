import type { ServiceSection } from "../service-workspace.types";
import type { WorkspaceProfile } from "../profiles/profile.types";
export function workspaceNavigationGroups(
  profile: WorkspaceProfile,
  advanced: boolean,
) {
  const available = [
    ...profile.sections,
    "notifications" as const,
    ...(advanced ? profile.upcoming : []),
  ];
  const definitions: { id: string; sections: ServiceSection[] }[] = [
    {
      id: "proxy",
      sections:
        profile.id === "minecraft-proxy"
          ? ["proxy-config", "minecraft-extensions"]
          : [],
    },
    {
      id: "minecraft",
      sections:
        profile.id === "minecraft"
          ? [
              "worlds",
              "players",
              "minecraft-config",
              "minecraft-identity",
              "software",
              "minecraft-extensions",
              "minecraft-modpacks",
              "minecraft-diagnostics",
            ]
          : [],
    },
    {
      id: "data",
      sections: ["files", "environment", "backups", "databases", "sftp"],
    },
    { id: "automation", sections: ["schedules", "operations"] },
    {
      id: "settings",
      sections: [
        ...(profile.id !== "minecraft" ? ["software" as const] : []),
        "domains",
        "network",
        "appearance",
        "members",
        "settings",
        "notifications",
      ],
    },
    {
      id: "advanced",
      sections: [
        "extensions",
        "players",
        "channels",
        "permissions",
        "logs",
        "modules",
      ],
    },
  ];
  const used = new Set<ServiceSection>(["overview"]);
  return definitions
    .map((group) => ({
      ...group,
      sections: group.sections.filter((id) => {
        if (!available.includes(id) || used.has(id)) return false;
        used.add(id);
        return true;
      }),
    }))
    .filter((group) => group.sections.length);
}
