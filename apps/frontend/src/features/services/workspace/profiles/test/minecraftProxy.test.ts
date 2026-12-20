import { expect, it } from "vitest";
import { resolveWorkspaceProfile } from "../workspaceProfiles";
import { workspaceNavigationGroups } from "../../navigation/navigationGroups";
it.each(["velocity", "bungeecord"])(
  "uses a proxy workspace for %s without worlds or mods",
  (engine) => {
    const profile = resolveWorkspaceProfile(
      "game_server",
      `tyravex.minecraft.proxy.${engine}`,
    );
    expect(profile.id).toBe("minecraft-proxy");
    expect(profile.sections).toContain("proxy-config");
    expect(profile.sections).toContain("minecraft-extensions");
    for (const section of [
      "worlds",
      "players",
      "minecraft-config",
      "minecraft-modpacks",
      "environment",
    ])
      expect(profile.sections).not.toContain(section);
    const groups = workspaceNavigationGroups(profile, false);
    expect(groups.find((g) => g.id === "proxy")?.sections).toEqual([
      "proxy-config",
      "minecraft-extensions",
    ]);
  },
);
