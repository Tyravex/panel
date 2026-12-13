const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./fixtures.cjs");
const protocol = require("../protocol.cjs");
const {
  verifyManifest,
  pendingMigrations,
  newer,
  migrationChecksums,
} = require("../release-manifest.cjs");
const { fetchBytes } = require("../download.cjs");
test("accepts only LF/CRLF equivalents of a migration and still rejects changed SQL", () => {
  const lf = Buffer.from("CREATE TABLE example(id integer);\n-- retained\n"),
    crlf = Buffer.from(lf.toString().replace(/\n/g, "\r\n"));
  const entry = { name: "20260101000000_initial", ...migrationChecksums(lf) },
    manifest = { migrations: [entry] };
  assert.deepEqual(
    pendingMigrations(
      [{ name: entry.name, sha256: migrationChecksums(crlf).sha256 }],
      manifest,
    ),
    [],
  );
  assert.throws(
    () =>
      pendingMigrations(
        [
          {
            name: entry.name,
            sha256: migrationChecksums(Buffer.from("DROP TABLE example;\r\n"))
              .sha256,
          },
        ],
        manifest,
      ),
    /HISTORY_CHANGED/,
  );
  assert.equal(
    migrationChecksums(crlf).lineEndingSha256.includes(entry.sha256),
    true,
  );
});
const fs = require("node:fs");
const path = require("node:path");
const { runtimeDirectory } = require("../../native/supervisor.cjs");

test("native rollback accepts the original runtime but rejects arbitrary code paths", async (t) => {
  const f = await fixture(t),
    directory = f.config.directory;
  const runtime = path.join(directory, "runtime"),
    candidate = path.join(directory, "releases", "candidate");
  for (const item of [runtime, candidate]) {
    const main = path.join(item, "apps/backend/dist/src/main.js");
    fs.mkdirSync(path.dirname(main), { recursive: true });
    fs.writeFileSync(main, "// fixture");
  }
  assert.equal(runtimeDirectory(directory, {}), runtime);
  assert.equal(
    runtimeDirectory(directory, { runtimeDirectory: runtime }),
    runtime,
  );
  assert.equal(
    runtimeDirectory(directory, { runtimeDirectory: candidate }),
    candidate,
  );
  assert.throws(
    () => runtimeDirectory(directory, { runtimeDirectory: directory }),
    /RUNTIME_PATH_INVALID/,
  );
});
test("authenticates scope, deployment, request age and payload integrity", async (t) => {
  const f = await fixture(t),
    value = f.command("PLAN"),
    signed = protocol.seal(value, f.config.key, "request");
  assert.deepEqual(
    protocol.validateRequest(
      protocol.unseal(signed, f.config.key, "request"),
      f.config.deploymentId,
    ),
    value,
  );
  assert.throws(
    () => protocol.unseal(signed, f.config.key, "state"),
    /MESSAGE_INVALID/,
  );
  assert.throws(
    () =>
      protocol.unseal(
        { ...signed, data: { ...value, version: "9.0.0" } },
        f.config.key,
        "request",
      ),
    /MESSAGE_INVALID/,
  );
  assert.throws(
    () => protocol.validateRequest(value, "another-deployment"),
    /REQUEST_INVALID/,
  );
  assert.throws(
    () =>
      protocol.validateRequest(
        { ...value, createdAt: Date.now() - 600001 },
        f.config.deploymentId,
      ),
    /REQUEST_INVALID/,
  );
  assert.throws(
    () =>
      protocol.validateRequest(
        { ...value, operation: "SHELL" },
        f.config.deploymentId,
      ),
    /REQUEST_INVALID/,
  );
});
test("verifies pinned signing key and immutable migration history", async (t) => {
  const f = await fixture(t);
  assert.equal(
    verifyManifest(f.manifestBytes, f.signature, f.config.publicKey).version,
    "1.0.1",
  );
  assert.throws(
    () => verifyManifest(Buffer.from("{}"), f.signature, f.config.publicKey),
    /SIGNATURE/,
  );
  assert.throws(
    () =>
      pendingMigrations(
        [{ ...f.snapshot.migrations[0], sha256: "f".repeat(64) }],
        f.manifest,
      ),
    /HISTORY_CHANGED/,
  );
  assert.equal(newer("1.0.0", "1.0.0-rc.3"), true);
  assert.equal(newer("1.0.0-beta.2", "1.0.0"), false);
});
test("rejects private endpoints, redirect escapes and oversized download bodies", async () => {
  await assert.rejects(
    fetchBytes("http://127.0.0.1/private", 100),
    /SOURCE_INVALID/,
  );
  await assert.rejects(
    fetchBytes(
      "https://github.com/x",
      100,
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://evil.invalid/key" },
        }),
    ),
    /SOURCE_INVALID/,
  );
  await assert.rejects(
    fetchBytes("https://github.com/x", 3, async () => new Response("1234")),
    /SIZE_LIMIT/,
  );
});
test("handles midnight windows by the day on which they start and observes DST", () => {
  const p = {
    timeZone: "Europe/Warsaw",
    updateDays: [1],
    windowStart: "23:00",
    windowEnd: "02:00",
  };
  assert.equal(protocol.inWindow(p, new Date("2026-12-14T22:30:00Z")), true);
  assert.equal(protocol.inWindow(p, new Date("2026-12-15T00:30:00Z")), true);
  assert.equal(protocol.inWindow(p, new Date("2026-12-15T01:30:00Z")), false);
  assert.equal(
    protocol.inWindow(
      { ...p, updateDays: [0], windowStart: "01:00", windowEnd: "04:00" },
      new Date("2026-10-25T01:30:00Z"),
    ),
    true,
  );
});
