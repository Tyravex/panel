const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync, execFileSync } = require("node:child_process");
const {
  owned,
  root,
} = require("../../../deployment/updater/test/fixtures.cjs");
const { packageUpdate } = require("../package-update.cjs");
const { prepareUpdate } = require("../prepare-update.cjs");

test("packages tagged source and compiled identity into a signed, verifiable release", async (t) => {
  const directory = owned(t),
    source = path.join(directory, "source");
  fs.mkdirSync(source);
  execFileSync("git", ["init", "--quiet", source], { stdio: "ignore" });
  const files = {
    ".gitignore": "**/dist/\n",
    "package.json": "{}",
    "apps/backend/package.json": "{}",
    ".dockerignore": "**/node_modules\n**/dist\n",
    "apps/backend/src/modules/system-settings/backups/panel-backup.store.ts":
      "export const backup = true;",
    "apps/backend/src/modules/plugins/storage/plugin-json-reader.ts":
      "export const storage = true;",
    "apps/backend/storage/private-runtime.txt": "MUST_NOT_PACKAGE",
    "plugins/native-source.lock.json": JSON.stringify({
      pluginApiVersion: 1,
      plugins: [],
    }),
    "apps/backend/prisma/migrations/20260101000000_initial/migration.sql":
      "SELECT 1;",
  };
  // Import only this disposable fixture. The real workspace index is never changed.
  let stream =
    "commit refs/heads/main\ncommitter Fixture <fixture@test.invalid> 1700000000 +0000\ndata 7\nfixture\n";
  for (const [name, value] of Object.entries(files))
    stream += `M 100644 inline ${name}\ndata ${Buffer.byteLength(value)}\n${value}\n`;
  stream += "\n";
  const imported = spawnSync("git", ["-C", source, "fast-import", "--quiet"], {
    input: stream,
    encoding: "utf8",
  });
  assert.equal(imported.status, 0, imported.stderr);
  execFileSync("git", [
    "-C",
    source,
    "symbolic-ref",
    "HEAD",
    "refs/heads/main",
  ]);
  // Materialize the fixture using the imported object contents, without checkout.
  for (const [name, value] of Object.entries(files)) {
    const file = path.join(source, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  }
  // Populate the disposable index from its own tree so status can inspect it.
  execFileSync("git", ["-C", source, "read-tree", "HEAD"]);
  execFileSync("git", ["-C", source, "tag", "v1.0.1"]);
  const commit = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const generated = {
    "apps/backend/dist/src/main.js": "// fixture",
    "apps/backend/dist/src/modules/panel-updates/panel-build.js": `exports.PANEL_BUILD=${JSON.stringify({ version: "1.0.1", commit, channel: "stable" })};`,
    "apps/frontend/dist/index.html": "<!doctype html>",
    "packages/types/dist/index.js": "// types",
    "apps/backend/dist/src/modules/system-settings/backups/panel-backup.store.js":
      "exports.backup = true;",
    "apps/backend/dist/src/modules/plugins/storage/plugin-json-reader.js":
      "exports.storage = true;",
  };
  for (const [name, value] of Object.entries(generated)) {
    const file = path.join(source, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  }
  const keys = crypto.generateKeyPairSync("ed25519"),
    keyFile = path.join(directory, "sign.pem"),
    publicKeyPath = path.join(directory, "public.pem");
  fs.writeFileSync(
    keyFile,
    keys.privateKey.export({ type: "pkcs8", format: "pem" }),
    { mode: 0o600 },
  );
  fs.writeFileSync(
    publicKeyPath,
    keys.publicKey.export({ type: "spki", format: "pem" }),
  );
  const output = path.join(directory, "assets");
  const built = await packageUpdate({
    source,
    output,
    keyFile,
    dependencyRoot: root,
  });
  assert.equal(built.version, "1.0.1");
  assert.equal(built.commit, commit);
  assert.equal(
    fs.readFileSync(path.join(output, "panel-release-public.pem"), "utf8"),
    fs.readFileSync(publicKeyPath, "utf8"),
  );
  assert.match(built.publicKeyFingerprint, /^[a-f0-9]{64}$/);
  const result = await prepareUpdate({
    manifestPath: path.join(output, "panel-manifest.json"),
    signaturePath: path.join(output, "panel-manifest.sig"),
    artifactPath: path.join(output, "panel-update.zip"),
    publicKeyPath,
    destination: path.join(directory, "prepared"),
    dependencyRoot: root,
  });
  assert.equal(result.state, "PREPARED");
  assert.equal(fs.existsSync(path.join(result.directory, ".git")), false);
  for (const name of [
    ".dockerignore",
    "apps/backend/src/modules/system-settings/backups/panel-backup.store.ts",
    "apps/backend/src/modules/plugins/storage/plugin-json-reader.ts",
    "apps/backend/dist/src/modules/system-settings/backups/panel-backup.store.js",
    "apps/backend/dist/src/modules/plugins/storage/plugin-json-reader.js",
  ])
    assert.equal(
      fs.existsSync(path.join(result.directory, name)),
      true,
      `Missing release code: ${name}`,
    );
  assert.equal(
    fs.existsSync(
      path.join(result.directory, "apps/backend/storage/private-runtime.txt"),
    ),
    false,
  );
  const forged = JSON.parse(
    fs.readFileSync(path.join(output, "panel-manifest.json"), "utf8"),
  );
  forged.migrations[0].lineEndingSha256 = ["f".repeat(64)];
  const forgedBytes = Buffer.from(JSON.stringify(forged)),
    forgedManifest = path.join(directory, "forged-manifest.json"),
    forgedSignature = path.join(directory, "forged-manifest.sig");
  fs.writeFileSync(forgedManifest, forgedBytes);
  fs.writeFileSync(
    forgedSignature,
    crypto.sign(null, forgedBytes, keys.privateKey),
  );
  await assert.rejects(
    prepareUpdate({
      manifestPath: forgedManifest,
      signaturePath: forgedSignature,
      artifactPath: path.join(output, "panel-update.zip"),
      publicKeyPath,
      destination: path.join(directory, "forged-output"),
      dependencyRoot: root,
    }),
    /PACKAGE_MIGRATIONS_INVALID/,
  );
  assert.equal(fs.existsSync(path.join(directory, "forged-output")), false);
  fs.writeFileSync(path.join(source, "unreviewed.txt"), "unexpected");
  await assert.rejects(
    packageUpdate({
      source,
      output: path.join(directory, "rejected"),
      keyFile,
      dependencyRoot: root,
    }),
    /CLEAN_SOURCE_REQUIRED/,
  );
});
