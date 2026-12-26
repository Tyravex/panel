const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { fixture } = require("./fixtures.cjs");
const { execute, tick } = require("../runner.cjs");
const { message, seal, writeJSON } = require("../protocol.cjs");
const { download } = require("../download.cjs");
const { assertPluginCompatibility } = require("../plugin-compatibility.cjs");

const support = {
  id: "tyravex.support-center",
  name: "Support Center",
  version: "0.4.1",
  compatibleInstalledVersions: ["0.4.0"],
};
const snapshot = (version = "0.4.0") => ({
  migrations: [],
  pluginApiVersion: 1,
  compatibilityReady: true,
  nativePluginIds: [support.id],
  nativePluginVersions: { [support.id]: version },
});
const plan = (f, installed = snapshot()) =>
  execute(
    f.config,
    {
      ...f.command("PLAN"),
      snapshot: { ...installed, migrations: f.snapshot.migrations },
    },
    { request: f.request },
  );

test("plans and installs signed code that explicitly supports the installed older native plugin", async (t) => {
  const f = await fixture(t, { plugins: [support] });
  const { result } = await plan(f);
  assert.equal(result.version, "1.0.1");
  assert.equal(result.pluginSnapshotHash, undefined);
  const events = [];
  const installed = await execute(
    f.config,
    {
      ...f.command("INSTALL"),
      snapshot: { ...snapshot(), migrations: f.snapshot.migrations },
      planId: result.id,
      planHash: result.planHash,
      backup: {
        id: crypto.randomUUID(),
        sha256: "c".repeat(64),
        verified: true,
      },
    },
    {
      adapter: {
        prepare: async () => {
          events.push("prepare");
          return {};
        },
        stop: async () => events.push("stop"),
        start: async () => events.push("start"),
      },
      health: async () => {},
    },
  );
  assert.equal(installed.phase, "SUCCEEDED");
  assert.deepEqual(events, ["prepare", "stop", "start"]);
});

test("exact installed versions keep working without compatibility declarations", async (t) => {
  const f = await fixture(t, {
    plugins: [{ ...support, compatibleInstalledVersions: undefined }],
  });
  assert.equal((await plan(f, snapshot("0.4.1"))).phase, "PLANNED");
});

for (const version of ["0.3.0", "0.4.2"])
  test(`rejects undeclared or newer installed plugin ${version} with bounded conflict details`, async (t) => {
    const f = await fixture(t, { plugins: [support] });
    await assert.rejects(plan(f, snapshot(version)), (error) => {
      assert.equal(error.message, "UPDATE_PLUGIN_COMPATIBILITY_REQUIRED");
      assert.deepEqual(error.pluginConflicts, [
        {
          id: support.id,
          name: support.name,
          installedVersion: version,
          targetVersion: "0.4.1",
          reason: "VERSION_UNSUPPORTED",
        },
      ]);
      return true;
    });
    assert.equal(fs.existsSync(path.join(f.config.hostRoot, "plans")), false);
  });

test("does not accept a future installed version even if declared by the target", async (t) => {
  const f = await fixture(t, {
    plugins: [{ ...support, compatibleInstalledVersions: ["0.4.2"] }],
  });
  await assert.rejects(
    plan(f, snapshot("0.4.2")),
    /UPDATE_PLUGIN_COMPATIBILITY_REQUIRED/,
  );
});

test("rejects a plugin omitted from the target package", async (t) => {
  const f = await fixture(t);
  await assert.rejects(plan(f), (error) => {
    assert.equal(error.pluginConflicts[0].reason, "PLUGIN_MISSING");
    assert.equal(error.pluginConflicts[0].targetVersion, null);
    return true;
  });
});

test("rejects changed installed plugin snapshots before preparing or stopping the panel", async (t) => {
  const f = await fixture(t, { plugins: [support] });
  const { result } = await plan(f);
  await assert.rejects(
    execute(
      f.config,
      {
        ...f.command("INSTALL"),
        planId: result.id,
        planHash: result.planHash,
        snapshot: f.snapshot,
        backup: {
          id: crypto.randomUUID(),
          sha256: "c".repeat(64),
          verified: true,
        },
      },
      {
        adapter: {
          prepare: async () => assert.fail("must not prepare"),
          stop: async () => assert.fail("must not stop"),
        },
      },
    ),
    /UPDATE_PLAN_CHANGED/,
  );
});

test("rejects a tampered cached ZIP before reading plugin declarations", async (t) => {
  const f = await fixture(t, { plugins: [support] });
  const archive = await download(f.config, "1.0.1", () => {}, {
    request: f.request,
  });
  const file = path.join(archive.target, "panel-update.zip");
  const bytes = fs.readFileSync(file);
  bytes[bytes.length - 1] ^= 1;
  fs.writeFileSync(file, bytes);
  await assert.rejects(
    assertPluginCompatibility(f.config, archive, snapshot()),
    /UPDATE_CHECKSUM_INVALID/,
  );
});

test("rejects a declaration that does not match the reviewed file inventory", async (t) => {
  const f = await fixture(t, {
    plugins: [support],
    files: {
      "apps/backend/src/plugins/support-center/plugin.manifest.json":
        JSON.stringify({ ...support, name: "Changed" }),
    },
  });
  await assert.rejects(plan(f), /UPDATE_PLUGIN_COMPATIBILITY_REQUIRED/);
});

test("retains plugin conflicts in the authenticated failure receipt", async (t) => {
  const f = await fixture(t, { plugins: [support] });
  const request = {
    ...f.command("PLAN"),
    snapshot: { ...snapshot("0.3.0"), migrations: f.snapshot.migrations },
  };
  const stateFile = path.join(
    f.config.queueDirectory,
    request.id + ".state.json",
  );
  writeJSON(
    path.join(f.config.queueDirectory, request.id + ".request.json"),
    seal(request, f.config.key, "request"),
  );
  await tick(f.config, { request: f.request });
  const state = message(stateFile, f.config.key, "state");
  assert.equal(state.phase, "FAILED");
  assert.equal(state.error, "UPDATE_PLUGIN_COMPATIBILITY_REQUIRED");
  assert.equal(state.result.pluginConflicts[0].name, "Support Center");
});

test("fails closed for malformed snapshots and incompatible host API", async (t) => {
  const f = await fixture(t, { plugins: [support] });
  for (const invalid of [
    { ...snapshot(), pluginApiVersion: 2 },
    { ...snapshot(), compatibilityReady: false },
    { ...snapshot(), nativePluginIds: [support.id, support.id] },
    { ...snapshot(), nativePluginVersions: {} },
  ])
    await assert.rejects(
      plan(f, invalid),
      /UPDATE_PLUGIN_COMPATIBILITY_REQUIRED/,
    );
});
