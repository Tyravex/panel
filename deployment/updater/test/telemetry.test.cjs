const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./fixtures.cjs");
const { state } = require("../telemetry.cjs");
const { writeState } = require("../runner.cjs");

test("signed progress survives worker restart and preserves migration facts without fake increments", async (t) => {
  const f = await fixture(t),
    request = f.command("INSTALL");
  writeState(f.config, request, "VERIFYING", {
    completedStages: ["download", "backup"],
    pendingMigrations: 0,
  });
  const initial = state(f.config, request, "PREPARING", {
    completedStages: ["verify"],
  });
  assert.equal(initial.progress, 42);
  assert.equal(initial.pendingMigrations, 0);
  writeState(f.config, request, "PREPARING", { completedStages: ["verify"] });
  const second = state(f.config, request, "PREPARING");
  assert.equal(second.progress, 42);
  assert.equal(second.events.length, 2);
  assert.ok(second.revision > initial.revision);
});
test("rollback is a visible phase and does not report success", async (t) => {
  const f = await fixture(t),
    request = f.command("INSTALL");
  const value = state(f.config, request, "ROLLING_BACK", {
    completedStages: ["download", "verify", "backup", "install"],
  });
  assert.equal(value.events[0].level, "warning");
  assert.equal(value.progress, 57);
  assert.throws(
    () => state(f.config, request, "secret output"),
    /UPDATER_PHASE_INVALID/,
  );
});
