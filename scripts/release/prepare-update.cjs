const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const workspace = path.resolve(__dirname, "../..");
const contains = (parent, child) =>
  child === parent || child.startsWith(parent + path.sep);

/** Offline preparation only. Activation, database changes and process restarts are separate. */
async function prepareUpdate({
  manifestPath,
  signaturePath,
  publicKeyPath,
  artifactPath,
  destination,
  dependencyRoot = path.resolve(__dirname, "../.."),
}) {
  const load = createRequire(
    path.join(dependencyRoot, "apps/backend/package.json"),
  );
  const JSZip = load("jszip");
  if ((await fs.stat(artifactPath)).size > 128 * 1024 * 1024)
    throw Error("UPDATE_SIZE_LIMIT");
  const [manifestBytes, signature, key, archive] = await Promise.all([
    fs.readFile(manifestPath),
    fs.readFile(signaturePath),
    fs.readFile(publicKeyPath),
    fs.readFile(artifactPath),
  ]);
  if (
    manifestBytes.length > 65536 ||
    signature.length > 1024 ||
    archive.length > 128 * 1024 * 1024
  )
    throw Error("UPDATE_SIZE_LIMIT");
  const publicKey = crypto.createPublicKey(key);
  if (
    publicKey.asymmetricKeyType !== "ed25519" ||
    !crypto.verify(null, manifestBytes, publicKey, signature)
  )
    throw Error("UPDATE_SIGNATURE_INVALID");
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  if (
    manifest.format !== "tyravex-panel-release" ||
    ![1, 2].includes(manifest.formatVersion) ||
    !/^\d+\.\d+\.\d+(?:-(?:beta|rc)\.(?:0|[1-9]\d*))?$/.test(
      manifest.version,
    ) ||
    !/^\d+$/.test(String(manifest.nodeMajor)) ||
    (manifest.formatVersion === 1 &&
      (!Number.isInteger(manifest.databaseSchemaVersion) ||
        manifest.databaseSchemaVersion < 1)) ||
    !/^[a-f0-9]{64}$/.test(manifest.sha256)
  )
    throw Error("UPDATE_MANIFEST_INVALID");
  if (manifest.formatVersion === 2) {
    require("../../deployment/updater/release-manifest.cjs").validateManifest(
      manifest,
    );
    if ((await fs.stat(artifactPath)).size !== manifest.bytes)
      throw Error("UPDATE_CHECKSUM_INVALID");
  }
  if (
    crypto.createHash("sha256").update(archive).digest("hex") !==
    manifest.sha256
  )
    throw Error("UPDATE_CHECKSUM_INVALID");
  if (Number(process.versions.node.split(".")[0]) < manifest.nodeMajor)
    throw Error("UPDATE_NODE_VERSION_REQUIRED");
  const parent = await fs.realpath(path.dirname(path.resolve(destination)));
  const target = path.join(parent, path.basename(destination));
  if (contains(workspace, target) || contains(target, workspace))
    throw Error("UPDATE_DEVELOPMENT_WORKSPACE_PROTECTED");
  const zip = await JSZip.loadAsync(archive, {
    checkCRC32: false,
    createFolders: false,
  });
  const entries = Object.values(zip.files);
  if (entries.length > 50000) throw Error("UPDATE_ENTRY_LIMIT");
  let total = 0;
  const checked = [];
  const normalizedPaths = new Set();
  for (const entry of entries) {
    const name = entry.unsafeOriginalName || entry.name;
    const segments = name.replace(/\/$/, "").split("/");
    const mode =
      typeof entry.unixPermissions === "number" ? entry.unixPermissions : 0;
    if (
      !name ||
      name.includes("\\") ||
      name.startsWith("/") ||
      name.includes(":") ||
      /[\x00-\x1f]/.test(name) ||
      segments.some(
        (s) =>
          !s ||
          s === "." ||
          s === ".." ||
          /^\.env(?:\.|$)/i.test(s) ||
          [".git", "local-data", ".aws", ".ssh"].includes(s.toLowerCase()),
      ) ||
      (mode & 0o170000) === 0o120000
    )
      throw Error("UPDATE_UNSAFE_PATH");
    const output = path.resolve(target, ...segments);
    if (!contains(target, output)) throw Error("UPDATE_UNSAFE_PATH");
    if (entry.dir) continue;
    const normalized = name.toLowerCase();
    if (
      normalizedPaths.has(normalized) ||
      segments.some(
        (part) =>
          /[. ]$/.test(part) ||
          /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
      )
    )
      throw Error("UPDATE_UNSAFE_PATH");
    normalizedPaths.add(normalized);
    // The signed archive hash verifies integrity; inspect sizes before decompressing entries.
    if (entry._data?.uncompressedSize > 64 * 1024 * 1024)
      throw Error("UPDATE_FILE_SIZE_LIMIT");
    total += entry._data?.uncompressedSize || 0;
    if (total > 512 * 1024 * 1024) throw Error("UPDATE_EXPANSION_LIMIT");
    checked.push({ entry, output });
  }
  if (
    !zip.file("release.json") ||
    !zip.file("apps/backend/dist/src/main.js") ||
    !zip.file("apps/frontend/dist/index.html")
  )
    throw Error("UPDATE_PACKAGE_INCOMPLETE");
  const embedded = JSON.parse(await zip.file("release.json").async("string"));
  if (embedded.version !== manifest.version)
    throw Error("UPDATE_PACKAGE_VERSION_MISMATCH");
  if (manifest.formatVersion === 2) {
    if (embedded.commit !== manifest.commit)
      throw Error("UPDATE_PACKAGE_VERSION_MISMATCH");
    const migrations = Object.keys(zip.files).filter((name) =>
      /^apps\/backend\/prisma\/migrations\/[^/]+\/migration\.sql$/.test(name),
    );
    if (migrations.length !== manifest.migrations.length)
      throw Error("UPDATE_PACKAGE_MIGRATIONS_INVALID");
    for (const migration of manifest.migrations) {
      const entry = zip.file(
        `apps/backend/prisma/migrations/${migration.name}/migration.sql`,
      );
      if (
        !entry ||
        crypto
          .createHash("sha256")
          .update(await entry.async("nodebuffer"))
          .digest("hex") !== migration.sha256
      )
        throw Error("UPDATE_PACKAGE_MIGRATIONS_INVALID");
      if (migration.lineEndingSha256 !== undefined) {
        const {
          migrationChecksums,
        } = require("../../deployment/updater/release-manifest.cjs");
        const actual = migrationChecksums(await entry.async("nodebuffer"));
        if (
          JSON.stringify([...migration.lineEndingSha256].sort()) !==
          JSON.stringify(actual.lineEndingSha256)
        )
          throw Error("UPDATE_PACKAGE_MIGRATIONS_INVALID");
      }
    }
    const lockEntry = zip.file("plugins/native-source.lock.json");
    if (!lockEntry) throw Error("UPDATE_PLUGIN_COMPATIBILITY_REQUIRED");
    const lock = JSON.parse(await lockEntry.async("string"));
    const versions = Object.fromEntries(
      (lock.plugins ?? []).map((plugin) => [plugin.id, plugin.version]),
    );
    const canonical =
      require("../../deployment/updater/protocol.cjs").canonical;
    if (
      lock.pluginApiVersion !== manifest.pluginApiVersion ||
      canonical(versions) !== canonical(manifest.nativePluginVersions)
    )
      throw Error("UPDATE_PLUGIN_COMPATIBILITY_REQUIRED");
  }
  // Exclusive creation avoids replacing an existing release or following a pre-existing directory link.
  await fs.mkdir(target, { recursive: false, mode: 0o700 });
  try {
    for (const { entry, output } of checked) {
      await fs.mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
      await fs.writeFile(output, await entry.async("nodebuffer"), {
        flag: "wx",
        mode: 0o600,
      });
    }
    await fs.writeFile(
      path.join(target, "verified-release.json"),
      JSON.stringify(
        {
          manifest,
          preparedAt: new Date().toISOString(),
          state: "PREPARED",
          activationRequires: [
            "verified-backup",
            "maintenance",
            "migration-approval",
            "deployment-healthcheck",
          ],
        },
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    );
  } catch (error) {
    throw new Error("UPDATE_PREPARATION_FAILED", { cause: error });
  }
  return { directory: target, version: manifest.version, state: "PREPARED" };
}
module.exports = { prepareUpdate };
if (require.main === module) {
  const args = process.argv.slice(2);
  const input = {};
  const names = {
    "--manifest": "manifestPath",
    "--signature": "signaturePath",
    "--public-key": "publicKeyPath",
    "--artifact": "artifactPath",
    "--destination": "destination",
  };
  for (let i = 0; i < args.length; i += 2) {
    if (!names[args[i]] || !args[i + 1])
      throw Error(
        "Usage: prepare-update.cjs --manifest file --signature file --public-key file --artifact file --destination new-directory",
      );
    input[names[args[i]]] = args[i + 1];
  }
  if (Object.keys(input).length !== 5)
    throw Error("Five release arguments are required");
  prepareUpdate(input).then(
    (value) => console.log(JSON.stringify(value)),
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}
