const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const { safePath, writeJSON, readJSON } = require("../protocol.cjs");
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

/** Copy only reviewed executable sources and JSZip's self-contained licensed build. */
function bundle(config, sourceRoot, name = "executor") {
  if (!/^executor(?:-next-[a-f0-9-]{36})?$/.test(name))
    throw Error("AUTOSTART_RUNTIME_TARGET_INVALID");
  sourceRoot = safePath(sourceRoot);
  const target = safePath(path.join(config.hostRoot, name));
  if (fs.existsSync(target)) throw Error("AUTOSTART_RUNTIME_ALREADY_EXISTS");
  const load = createRequire(
    path.join(sourceRoot, "apps/backend/package.json"),
  );
  const zipRoot = path.dirname(
    fs.realpathSync(load.resolve("jszip/package.json")),
  );
  const files = new Map();
  const collect = (relative) => {
    const absolute = safePath(path.join(sourceRoot, relative));
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      if (entry.name === "test" || entry.name === "node_modules") continue;
      const name = path.join(relative, entry.name);
      const file = safePath(path.join(sourceRoot, name));
      if (entry.isSymbolicLink()) throw Error("AUTOSTART_SOURCE_LINK_REJECTED");
      if (entry.isDirectory()) collect(name);
      else if (entry.isFile() && entry.name.endsWith(".cjs"))
        files.set(name, fs.readFileSync(file));
    }
  };
  for (const folder of [
    "deployment/updater",
    "deployment/native",
    "scripts/installation",
  ])
    collect(folder);
  files.set(
    "scripts/release/prepare-update.cjs",
    fs.readFileSync(
      safePath(path.join(sourceRoot, "scripts/release/prepare-update.cjs")),
    ),
  );
  files.set(
    "package.json",
    fs.readFileSync(safePath(path.join(sourceRoot, "package.json"))),
  );
  files.set("apps/backend/package.json", Buffer.from('{"private":true}'));
  const zipPackage = readJSON(path.join(zipRoot, "package.json"));
  files.set(
    "node_modules/jszip/package.json",
    Buffer.from(
      JSON.stringify({
        name: "jszip",
        version: zipPackage.version,
        license: zipPackage.license,
        main: "index.js",
      }),
    ),
  );
  files.set(
    "node_modules/jszip/index.js",
    fs.readFileSync(safePath(path.join(zipRoot, "dist/jszip.js"))),
  );
  files.set(
    "node_modules/jszip/LICENSE.markdown",
    fs.readFileSync(safePath(path.join(zipRoot, "LICENSE.markdown"))),
  );
  fs.mkdirSync(target, { mode: 0o700 });
  const checksums = {};
  for (const [name, bytes] of files) {
    const file = path.join(target, name);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    checksums[name.split(path.sep).join("/")] = hash(bytes);
  }
  writeJSON(
    path.join(target, "executor-manifest.json"),
    { format: 1, files: checksums },
    true,
  );
  // Resolve the private dependency before changing the deployment configuration.
  const zip = createRequire(path.join(target, "apps/backend/package.json"))(
    "jszip",
  );
  if (typeof zip.loadAsync !== "function")
    throw Error("AUTOSTART_RUNTIME_INVALID");
  return target;
}
function verifyBundle(target) {
  const manifest = readJSON(path.join(target, "executor-manifest.json"));
  if (
    manifest.format !== 1 ||
    !manifest.files ||
    Object.keys(manifest.files).length > 500
  )
    throw Error("AUTOSTART_RUNTIME_INVALID");
  for (const [name, digest] of Object.entries(manifest.files)) {
    if (
      path.isAbsolute(name) ||
      name.includes("..") ||
      name.includes("\\") ||
      !/^[a-f0-9]{64}$/.test(digest)
    )
      throw Error("AUTOSTART_RUNTIME_INVALID");
    if (hash(fs.readFileSync(safePath(path.join(target, name)))) !== digest)
      throw Error("AUTOSTART_RUNTIME_CHANGED");
  }
  return target;
}
module.exports = { bundle, verifyBundle };
