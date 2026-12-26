const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const { canonical, safePath } = require("./protocol.cjs");
const { verifyManifest, newer } = require("./release-manifest.cjs");

const idPattern = /^[a-z0-9][a-z0-9.-]{0,100}$/;
const versionPattern = /^\d{1,9}\.\d{1,9}\.\d{1,9}(?:-[0-9A-Za-z.-]{1,80})?$/;
const stableVersion = /^\d{1,9}\.\d{1,9}\.\d{1,9}$/;
const record = (value) =>
  value && typeof value === "object" && !Array.isArray(value);
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

function incompatible(pluginConflicts = []) {
  return Object.assign(Error("UPDATE_PLUGIN_COMPATIBILITY_REQUIRED"), {
    pluginConflicts,
  });
}

/** Read data only after authenticating the archive; never execute downloaded plugin code. */
async function declarations(config, archive) {
  const file = (name) => safePath(path.join(archive.target, name));
  const manifest = verifyManifest(
    fs.readFileSync(file("panel-manifest.json")),
    fs.readFileSync(file("panel-manifest.sig")),
    config.publicKey,
  );
  if (canonical(manifest) !== canonical(archive.manifest))
    throw Error("UPDATE_PLAN_CHANGED");
  const archivePath = file("panel-update.zip");
  if (fs.statSync(archivePath).size !== manifest.bytes)
    throw Error("UPDATE_CHECKSUM_INVALID");
  const bytes = fs.readFileSync(archivePath);
  if (bytes.length !== manifest.bytes || hash(bytes) !== manifest.sha256)
    throw Error("UPDATE_CHECKSUM_INVALID");
  const JSZip = createRequire(
    path.join(config.runtimeRoot, "apps/backend/package.json"),
  )("jszip");
  const zip = await JSZip.loadAsync(bytes, { createFolders: false });
  if (Object.keys(zip.files).length > 50000) throw Error("UPDATE_ENTRY_LIMIT");
  const read = async (name, maximum) => {
    const entry = zip.file(name);
    if (
      !entry ||
      entry.unsafeOriginalName !== name ||
      !Number.isSafeInteger(entry._data?.uncompressedSize) ||
      entry._data.uncompressedSize > maximum
    )
      throw incompatible();
    const value = await entry.async("nodebuffer");
    if (value.length > maximum) throw incompatible();
    return value;
  };
  const lock = JSON.parse(
    (await read("plugins/native-source.lock.json", 4 * 1024 ** 2)).toString(
      "utf8",
    ),
  );
  if (
    !Array.isArray(lock.plugins) ||
    lock.plugins.length > 100 ||
    lock.pluginApiVersion !== manifest.pluginApiVersion ||
    lock.plugins.some(
      (plugin) => !record(plugin) || !idPattern.test(plugin.id || ""),
    ) ||
    new Set(lock.plugins.map((plugin) => plugin.id)).size !==
      lock.plugins.length ||
    canonical(
      Object.fromEntries(
        lock.plugins.map((plugin) => [plugin.id, plugin.version]),
      ),
    ) !== canonical(manifest.nativePluginVersions)
  )
    throw incompatible();
  return async (id) => {
    const plugin = lock.plugins.find((item) => item.id === id);
    if (!plugin || !/^[a-z][a-z0-9-]{0,80}$/.test(plugin.key || ""))
      throw incompatible();
    const name = `apps/backend/src/plugins/${plugin.key}/plugin.manifest.json`;
    const bytes = await read(name, 65536);
    const inventory =
      Array.isArray(plugin.files) &&
      plugin.files.find((item) => item.path === name);
    const text = bytes.toString("utf8");
    // Composition inventories normalize CRLF, whereas the signed ZIP hash authenticates exact bytes.
    if (
      !Buffer.from(text, "utf8").equals(bytes) ||
      !inventory ||
      inventory.sha256 !== hash(Buffer.from(text.replace(/\r\n/g, "\n")))
    )
      throw incompatible();
    const declaration = JSON.parse(text);
    const compatible = declaration.compatibleInstalledVersions ?? [];
    if (
      declaration.id !== id ||
      declaration.version !== plugin.version ||
      declaration.runtime !== "native" ||
      declaration.type !== "integration" ||
      !Array.isArray(compatible) ||
      compatible.length > 20 ||
      new Set(compatible).size !== compatible.length ||
      compatible.some(
        (version) =>
          typeof version !== "string" || !stableVersion.test(version),
      )
    )
      throw incompatible();
    return declaration;
  };
}

/** Exact versions remain valid; older versions require an explicit signed compatibility declaration. */
async function assertPluginCompatibility(config, archive, snapshot) {
  const manifest = archive.manifest;
  if (
    !record(snapshot) ||
    snapshot.compatibilityReady !== true ||
    snapshot.pluginApiVersion !== manifest.pluginApiVersion ||
    !Array.isArray(snapshot.nativePluginIds) ||
    snapshot.nativePluginIds.length > 100 ||
    new Set(snapshot.nativePluginIds).size !==
      snapshot.nativePluginIds.length ||
    !record(snapshot.nativePluginVersions) ||
    Object.keys(snapshot.nativePluginVersions).length !==
      snapshot.nativePluginIds.length ||
    snapshot.nativePluginIds.some(
      (id) =>
        typeof id !== "string" ||
        !idPattern.test(id) ||
        typeof snapshot.nativePluginVersions[id] !== "string" ||
        !versionPattern.test(snapshot.nativePluginVersions[id]),
    )
  )
    throw incompatible();
  const conflicts = [];
  let declaration;
  for (const id of snapshot.nativePluginIds) {
    const installedVersion = snapshot.nativePluginVersions[id];
    const targetVersion = manifest.nativePluginVersions[id] ?? null;
    if (
      manifest.nativePluginIds.includes(id) &&
      installedVersion === targetVersion
    )
      continue;
    let name = id;
    if (manifest.nativePluginIds.includes(id)) {
      declaration ??= await declarations(config, archive);
      const plugin = await declaration(id);
      if (
        typeof plugin.name === "string" &&
        plugin.name.trim() &&
        plugin.name.length <= 120 &&
        !/[\x00-\x1f\x7f]/.test(plugin.name)
      )
        name = plugin.name;
      if (
        newer(targetVersion, installedVersion) &&
        plugin.compatibleInstalledVersions?.includes(installedVersion)
      )
        continue;
    }
    conflicts.push({
      id,
      name,
      installedVersion,
      targetVersion,
      reason: targetVersion === null ? "PLUGIN_MISSING" : "VERSION_UNSUPPORTED",
    });
  }
  if (conflicts.length) throw incompatible(conflicts);
  // Bind the reviewed plan to the installed set, including disabled plugins.
  return hash(
    Buffer.from(
      canonical({
        pluginApiVersion: snapshot.pluginApiVersion,
        nativePluginVersions: snapshot.nativePluginVersions,
      }),
    ),
  );
}

module.exports = { assertPluginCompatibility };
