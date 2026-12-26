const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const root = path.resolve(__dirname, "../../..");
const JSZip = createRequire(path.join(root, "apps/backend/package.json"))(
  "jszip",
);
const { hash } = require("../download.cjs");
const { writeJSON } = require("../protocol.cjs");
function owned(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "tyravex-updater-test-"),
  );
  t.after(() => {
    assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("tyravex-updater-test-"));
    assert.equal(fs.realpathSync(directory), directory);
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return directory;
}
async function fixture(
  t,
  { migration = false, version = "1.0.1", files = {}, plugins = [] } = {},
) {
  const directory = owned(t),
    hostRoot = path.join(directory, ".panel-updater"),
    queueDirectory = path.join(hostRoot, "queue");
  fs.mkdirSync(queueDirectory, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(directory, "data"));
  fs.writeFileSync(
    path.join(directory, "data", "preserved.txt"),
    "customer data",
  );
  fs.writeFileSync(
    path.join(directory, "native.json"),
    JSON.stringify({ version: 1, deploymentId: crypto.randomUUID() }),
  );
  fs.writeFileSync(path.join(directory, "environment.json"), "{}", {
    mode: 0o600,
  });
  const keys = crypto.generateKeyPairSync("ed25519"),
    publicKey = keys.publicKey.export({ type: "spki", format: "pem" }),
    publicKeyFile = path.join(hostRoot, "release.pem");
  fs.writeFileSync(publicKeyFile, publicKey, { mode: 0o600 });
  const zip = new JSZip(),
    first = {
      name: "20260101000000_initial",
      sha256: hash(Buffer.from("SELECT 1;")),
    };
  zip.file("release.json", JSON.stringify({ version, commit: "b".repeat(40) }));
  zip.file("apps/backend/dist/src/main.js", "// fixture");
  zip.file("apps/frontend/dist/index.html", "<!doctype html>");
  const nativePlugins = plugins.map((plugin) => {
    const key = plugin.id.replace(/^tyravex\./, "");
    const manifestPath = `apps/backend/src/plugins/${key}/plugin.manifest.json`;
    const bytes = Buffer.from(
      JSON.stringify({ type: "integration", runtime: "native", ...plugin }),
    );
    zip.file(manifestPath, bytes);
    return {
      id: plugin.id,
      key,
      version: plugin.version,
      files: [{ path: manifestPath, sha256: hash(bytes) }],
    };
  });
  zip.file(
    "plugins/native-source.lock.json",
    JSON.stringify({ pluginApiVersion: 1, plugins: nativePlugins }),
  );
  zip.file(
    `apps/backend/prisma/migrations/${first.name}/migration.sql`,
    "SELECT 1;",
  );
  const migrations = [first];
  if (migration) {
    zip.file(
      "apps/backend/prisma/migrations/20260102000000_next/migration.sql",
      "SELECT 2;",
    );
    migrations.push({
      name: "20260102000000_next",
      sha256: hash(Buffer.from("SELECT 2;")),
    });
  }
  for (const [name, value] of Object.entries(files)) zip.file(name, value);
  const archive = await zip.generateAsync({
    type: "nodebuffer",
    platform: "UNIX",
  });
  const manifest = {
    format: "tyravex-panel-release",
    formatVersion: 2,
    version,
    commit: "b".repeat(40),
    nodeMajor: 22,
    bytes: archive.length,
    sha256: hash(archive),
    migrations,
    nativePluginIds: plugins.map((plugin) => plugin.id),
    nativePluginVersions: Object.fromEntries(
      plugins.map((plugin) => [plugin.id, plugin.version]),
    ),
    pluginApiVersion: 1,
    rollbackCompatible: false,
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest)),
    signature = crypto.sign(null, manifestBytes, keys.privateKey);
  const request = async (url) =>
    new Response(
      String(url).endsWith("panel-manifest.json")
        ? manifestBytes
        : String(url).endsWith("panel-manifest.sig")
          ? signature
          : archive,
    );
  const config = {
    format: 1,
    directory,
    hostRoot,
    queueDirectory,
    deploymentId: crypto.randomUUID(),
    key: crypto.randomBytes(32).toString("hex"),
    publicKey,
    publicKeyFile,
    mode: "native",
    runtimeRoot: root,
    currentVersion: "1.0.0",
    currentCommit: "a".repeat(40),
    publicUrl: "http://127.0.0.1:19000",
    controlPort: 19100,
  };
  const snapshot = {
    migrations: [first],
    nativePluginIds: [],
    nativePluginVersions: {},
    pluginApiVersion: 1,
    compatibilityReady: true,
  };
  const command = (operation) => ({
    format: 1,
    id: crypto.randomUUID(),
    deploymentId: config.deploymentId,
    operation,
    version,
    createdAt: Date.now(),
    snapshot,
  });
  return {
    config,
    manifest,
    manifestBytes,
    signature,
    archive,
    request,
    snapshot,
    command,
    keys,
  };
}
module.exports = { owned, fixture, root };
