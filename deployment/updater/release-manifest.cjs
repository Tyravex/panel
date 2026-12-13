const crypto = require("node:crypto");
const { versionPattern } = require("./protocol.cjs");
function migrationChecksums(bytes) {
  const raw = Buffer.from(bytes),
    text = raw.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(raw))
    throw Error("UPDATE_PACKAGE_MIGRATIONS_INVALID");
  const hash = (value) =>
    crypto.createHash("sha256").update(value).digest("hex");
  const sha256 = hash(raw),
    lf = text.replace(/\r\n/g, "\n");
  const lineEndingSha256 = [
    ...new Set([hash(lf), hash(lf.replace(/\n/g, "\r\n"))]),
  ]
    .filter((value) => value !== sha256)
    .sort();
  return { sha256, lineEndingSha256 };
}
function validateManifest(value) {
  if (
    !value ||
    value.format !== "tyravex-panel-release" ||
    value.formatVersion !== 2 ||
    !versionPattern.test(value.version || "") ||
    !/^[a-f0-9]{40,64}$/.test(value.commit || "") ||
    value.nodeMajor !== 22 ||
    !Number.isSafeInteger(value.bytes) ||
    value.bytes < 1 ||
    value.bytes > 128 * 1024 ** 2 ||
    !/^[a-f0-9]{64}$/.test(value.sha256 || "") ||
    !Array.isArray(value.migrations) ||
    value.migrations.length > 2000 ||
    !Array.isArray(value.nativePluginIds) ||
    value.nativePluginIds.length > 100 ||
    value.nativePluginIds.some(
      (id) => typeof id !== "string" || !/^[a-z0-9][a-z0-9.-]{0,100}$/.test(id),
    ) ||
    typeof value.rollbackCompatible !== "boolean"
  )
    throw Error("UPDATE_MANIFEST_INVALID");
  const names = new Set();
  if (
    !Number.isInteger(value.pluginApiVersion) ||
    value.pluginApiVersion < 1 ||
    value.pluginApiVersion > 1000 ||
    !value.nativePluginVersions ||
    typeof value.nativePluginVersions !== "object" ||
    Array.isArray(value.nativePluginVersions) ||
    Object.keys(value.nativePluginVersions).length !==
      value.nativePluginIds.length ||
    value.nativePluginIds.some(
      (id) => !versionPattern.test(value.nativePluginVersions[id] || ""),
    )
  )
    throw Error("UPDATE_MANIFEST_INVALID");
  for (const migration of value.migrations) {
    if (
      !migration ||
      !/^\d{14}_[a-z0-9_]{1,120}$/.test(migration.name || "") ||
      !/^[a-f0-9]{64}$/.test(migration.sha256 || "") ||
      (migration.lineEndingSha256 !== undefined &&
        (!Array.isArray(migration.lineEndingSha256) ||
          migration.lineEndingSha256.length > 2 ||
          new Set(migration.lineEndingSha256).size !==
            migration.lineEndingSha256.length ||
          migration.lineEndingSha256.some(
            (hash) => !/^[a-f0-9]{64}$/.test(hash),
          ))) ||
      names.has(migration.name)
    )
      throw Error("UPDATE_MANIFEST_INVALID");
    names.add(migration.name);
  }
  return value;
}
function verifyManifest(bytes, signature, publicKey) {
  if (bytes.length > 65536 || signature.length !== 64)
    throw Error("UPDATE_MANIFEST_INVALID");
  const key = crypto.createPublicKey(publicKey);
  if (
    key.asymmetricKeyType !== "ed25519" ||
    !crypto.verify(null, bytes, key, signature)
  )
    throw Error("UPDATE_SIGNATURE_INVALID");
  return validateManifest(JSON.parse(bytes.toString("utf8")));
}
function pendingMigrations(installed, manifest) {
  if (!Array.isArray(installed) || installed.length > 2000)
    throw Error("UPDATE_MIGRATION_SNAPSHOT_INVALID");
  const target = new Map(
    manifest.migrations.map((value) => [
      value.name,
      [value.sha256, ...(value.lineEndingSha256 ?? [])],
    ]),
  );
  const names = new Set();
  for (const row of installed) {
    if (
      !row ||
      names.has(row.name) ||
      !target.get(row.name)?.includes(row.sha256)
    )
      throw Error("UPDATE_MIGRATION_HISTORY_CHANGED");
    names.add(row.name);
  }
  return manifest.migrations.filter((value) => !names.has(value.name));
}
function newer(next, prior) {
  const parse = (value) => {
    const match = versionPattern.exec(value || "");
    if (!match) return null;
    return [
      BigInt(match[1]),
      BigInt(match[2]),
      BigInt(match[3]),
      BigInt(match[4] === "beta" ? 0 : match[4] === "rc" ? 1 : 2),
      BigInt(match[5] || 0),
    ];
  };
  const a = parse(next),
    b = parse(prior);
  if (!a || !b) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
module.exports = {
  validateManifest,
  verifyManifest,
  pendingMigrations,
  newer,
  migrationChecksums,
};
