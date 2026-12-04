const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises"),
  os = require("node:os"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { createRequire } = require("node:module");
const requireBackend = createRequire(
  path.resolve(__dirname, "../../../apps/backend/package.json"),
);
const JSZip = requireBackend("jszip");
const { prepareUpdate } = require("../prepare-update.cjs");

async function fixture(t, modify = () => {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tyravex-update-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const zip = new JSZip();
  zip.file("release.json", JSON.stringify({ version: "1.2.3" }));
  zip.file("apps/backend/dist/src/main.js", "// fixture");
  zip.file("apps/frontend/dist/index.html", "<!doctype html>");
  modify(zip);
  const archive = await zip.generateAsync({
    type: "nodebuffer",
    platform: "UNIX",
  });
  const manifest = Buffer.from(
    JSON.stringify({
      format: "tyravex-panel-release",
      formatVersion: 1,
      version: "1.2.3",
      nodeMajor: 22,
      databaseSchemaVersion: 1,
      sha256: crypto.createHash("sha256").update(archive).digest("hex"),
    }),
  );
  const paths = {
    manifestPath: path.join(dir, "manifest.json"),
    signaturePath: path.join(dir, "manifest.sig"),
    publicKeyPath: path.join(dir, "release.pem"),
    artifactPath: path.join(dir, "panel.zip"),
    destination: path.join(dir, "release"),
  };
  await fs.writeFile(paths.manifestPath, manifest);
  await fs.writeFile(
    paths.signaturePath,
    crypto.sign(null, manifest, privateKey),
  );
  await fs.writeFile(
    paths.publicKeyPath,
    publicKey.export({ type: "spki", format: "pem" }),
  );
  await fs.writeFile(paths.artifactPath, archive);
  return paths;
}
test("prepares an authentic release in a new directory without activating it", async (t) => {
  const paths = await fixture(t);
  assert.equal((await prepareUpdate(paths)).state, "PREPARED");
  assert.equal(
    JSON.parse(
      await fs.readFile(
        path.join(paths.destination, "verified-release.json"),
        "utf8",
      ),
    ).state,
    "PREPARED",
  );
  await assert.rejects(prepareUpdate(paths));
});
test("rejects altered package bytes before creating a release directory", async (t) => {
  const paths = await fixture(t);
  await fs.appendFile(paths.artifactPath, "tamper");
  await assert.rejects(prepareUpdate(paths), /CHECKSUM/);
  await assert.rejects(fs.stat(paths.destination));
});
test("rejects an untrusted signature", async (t) => {
  const paths = await fixture(t);
  await fs.writeFile(paths.signaturePath, Buffer.alloc(64));
  await assert.rejects(prepareUpdate(paths), /SIGNATURE/);
});
for (const name of [
  "../escape.txt",
  ".env",
  "apps/backend/.env.production",
  "local-data/key",
  "C:/outside.txt",
])
  test("rejects unsafe package entry " + name, async (t) => {
    const paths = await fixture(t, (zip) => zip.file(name, "blocked"));
    await assert.rejects(prepareUpdate(paths), /UNSAFE_PATH/);
    await assert.rejects(fs.stat(paths.destination));
  });
