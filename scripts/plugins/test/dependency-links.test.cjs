const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { linkDependencies } = require("../dependency-links.cjs");

function fixture(t, manifest) {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "tyravex-dependency-links-"),
  );
  const source = path.join(root, "source");
  const target = path.join(root, "isolated");
  for (const directory of [source, target]) fs.mkdirSync(directory);
  fs.mkdirSync(path.join(source, "node_modules"));
  fs.writeFileSync(path.join(source, "package.json"), JSON.stringify(manifest));
  t.after(() => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    assert.ok(path.basename(root).startsWith("tyravex-dependency-links-"));
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { source, target };
}
test("links declared packages and ignores a dangling extraneous dependency", (t) => {
  const f = fixture(t, { dependencies: { actual: "1.0.0" } });
  const actual = path.join(f.source, "node_modules/actual");
  fs.mkdirSync(actual);
  fs.symlinkSync(
    path.join(f.source, "gone"),
    path.join(f.source, "node_modules/stale"),
    process.platform === "win32" ? "junction" : "dir",
  );
  linkDependencies(f.source, f.target, "");
  assert.equal(
    fs.realpathSync(path.join(f.target, "node_modules/actual")),
    actual,
  );
  assert.equal(fs.existsSync(path.join(f.target, "node_modules/stale")), false);
});
test("rejects a missing declared runtime dependency instead of masking the error", (t) => {
  const f = fixture(t, { dependencies: { missing: "1.0.0" } });
  assert.throws(
    () => linkDependencies(f.source, f.target, ""),
    /Missing declared dependency missing/,
  );
});
test("keeps workspace contracts and tool caches isolated", (t) => {
  const f = fixture(t, { dependencies: { "@shared/types": "workspace:*" } });
  for (const root of [f.source, f.target])
    fs.mkdirSync(path.join(root, "packages/types"), { recursive: true });
  fs.mkdirSync(path.join(f.source, "node_modules/@shared"));
  fs.symlinkSync(
    path.join(f.source, "packages/types"),
    path.join(f.source, "node_modules/@shared/types"),
    process.platform === "win32" ? "junction" : "dir",
  );
  fs.mkdirSync(path.join(f.source, "node_modules/.cache"));
  linkDependencies(f.source, f.target, "");
  assert.equal(
    fs.realpathSync(path.join(f.target, "node_modules/@shared/types")),
    path.join(f.target, "packages/types"),
  );
  assert.equal(
    fs.existsSync(path.join(f.target, "node_modules/.cache")),
    false,
  );
});
test("permits an absent optional package", (t) => {
  const f = fixture(t, { optionalDependencies: { optional: "1.0.0" } });
  assert.doesNotThrow(() => linkDependencies(f.source, f.target, ""));
});
