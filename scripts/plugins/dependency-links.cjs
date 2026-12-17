const fs = require("node:fs");
const path = require("node:path");

/** Link declared packages only; stale local node_modules entries are not build inputs. */
function linkDependencies(sourceRoot, isolatedRoot, relative) {
  const project = path.join(sourceRoot, relative);
  const modules = path.join(project, "node_modules");
  const manifest = JSON.parse(
    fs.readFileSync(path.join(project, "package.json"), "utf8"),
  );
  const dependencies = {
    ...manifest.peerDependencies,
    ...manifest.devDependencies,
    ...manifest.dependencies,
    ...manifest.optionalDependencies,
  };
  const destination = path.join(isolatedRoot, relative, "node_modules");
  fs.mkdirSync(destination, { recursive: true });
  const link = (target, name) => {
    const entry = path.join(destination, name);
    fs.mkdirSync(path.dirname(entry), { recursive: true });
    fs.symlinkSync(
      target,
      entry,
      process.platform === "win32" ? "junction" : "dir",
    );
  };
  for (const name of Object.keys(dependencies).sort()) {
    if (
      !/^(?:@[a-zA-Z0-9._-]+\/)?[a-zA-Z0-9._-]+$/.test(name) ||
      name === "." ||
      name === ".."
    )
      throw Error("Invalid declared dependency name");
    const entry = path.join(modules, name);
    if (!fs.existsSync(entry)) {
      const optional =
        Object.hasOwn(manifest.optionalDependencies ?? {}, name) ||
        manifest.peerDependenciesMeta?.[name]?.optional === true;
      if (optional) continue;
      throw Error(`Missing declared dependency ${name} in ${relative || "."}`);
    }
    const target =
      name === "@shared/types"
        ? path.join(isolatedRoot, "packages/types")
        : fs.realpathSync(entry);
    if (!fs.statSync(target).isDirectory())
      throw Error(`Dependency is not a directory: ${name}`);
    link(target, name);
  }
  // Keep the content-addressed store shared, but never share .cache/.vite outputs.
  const store = path.join(modules, ".pnpm");
  if (fs.existsSync(store)) link(fs.realpathSync(store), ".pnpm");
}
module.exports = { linkDependencies };
