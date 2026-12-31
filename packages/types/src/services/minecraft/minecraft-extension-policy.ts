/** Shared presentation/catalog policy; the agent independently verifies the installed JAR. */
const support: Record<string, { kind: "plugin" | "mod"; loaders: string[] }> = {
  velocity: { kind: "plugin", loaders: ["velocity"] },
  bungeecord: { kind: "plugin", loaders: ["bungeecord"] },
  paper: { kind: "plugin", loaders: ["paper", "spigot", "bukkit"] },
  spigot: { kind: "plugin", loaders: ["spigot", "bukkit"] },
  purpur: { kind: "plugin", loaders: ["purpur", "paper", "spigot", "bukkit"] },
  fabric: { kind: "mod", loaders: ["fabric"] },
  quilt: { kind: "mod", loaders: ["quilt"] },
  forge: { kind: "mod", loaders: ["forge"] },
  neoforge: { kind: "mod", loaders: ["neoforge"] },
};
export function minecraftExtensionSupport(engine?: string | null) {
  const entry =
    engine && Object.prototype.hasOwnProperty.call(support, engine)
      ? support[engine]
      : null;
  return entry
    ? {
        kind: entry.kind,
        loaders: [...entry.loaders],
        // Quilt mods are supported; modpack loader provisioning requires its own acceptance path.
        modpacks: entry.kind === "mod" && engine !== "quilt",
      }
    : null;
}
