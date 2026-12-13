const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { fixture } = require("./fixtures.cjs");
const { execute, tick, writeState } = require("../runner.cjs");
const { seal, message, writeJSON } = require("../protocol.cjs");

const backup = () => ({
  id: crypto.randomUUID(),
  sha256: "c".repeat(64),
  verified: true,
});

test("completed and expired requests cannot starve the next queued operation", async (t) => {
  const f = await fixture(t);
  for (let i = 0; i < 101; i++) {
    const request = {
      ...f.command("DOWNLOAD"),
      id: `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`,
    };
    writeJSON(
      path.join(f.config.queueDirectory, request.id + ".request.json"),
      seal(request, f.config.key, "request"),
    );
    writeState(f.config, request, "DOWNLOADED");
  }
  const expired = { ...f.command("DOWNLOAD"), createdAt: Date.now() - 700000 };
  writeJSON(
    path.join(f.config.queueDirectory, expired.id + ".request.json"),
    seal(expired, f.config.key, "request"),
  );
  const fresh = {
    ...f.command("DOWNLOAD"),
    id: "ffffffff-ffff-ffff-ffff-ffffffffffff",
  };
  writeJSON(
    path.join(f.config.queueDirectory, fresh.id + ".request.json"),
    seal(fresh, f.config.key, "request"),
  );
  await tick(f.config, { request: f.request });
  await tick(f.config, { request: f.request });
  assert.equal(
    message(
      path.join(f.config.queueDirectory, fresh.id + ".state.json"),
      f.config.key,
      "state",
    ).phase,
    "DOWNLOADED",
  );
  assert.equal(
    message(
      path.join(f.config.queueDirectory, expired.id + ".state.json"),
      f.config.key,
      "state",
    ).error,
    "UPDATE_REQUEST_EXPIRED",
  );
});
function adapter(events, { migrationFails = false } = {}) {
  return {
    prepare: async (_c, release) => {
      events.push("prepare");
      return { runtimeDirectory: release };
    },
    stop: async () => events.push("stop"),
    start: async () => events.push("start"),
    migrate: async () => {
      events.push("migrate");
      if (migrationFails) throw Error("UPDATE_COMMAND_FAILED");
    },
  };
}
async function planned(f) {
  return (await execute(f.config, f.command("PLAN"), { request: f.request }))
    .result;
}
test("installs a verified release and preserves deployment data", async (t) => {
  const f = await fixture(t),
    plan = await planned(f),
    events = [];
  const result = await execute(
    f.config,
    {
      ...f.command("INSTALL"),
      planId: plan.id,
      planHash: plan.planHash,
      backup: backup(),
    },
    {
      request: f.request,
      adapter: adapter(events),
      health: async (_c, v) => assert.ok(["1.0.0", "1.0.1"].includes(v)),
    },
  );
  assert.equal(result.phase, "SUCCEEDED");
  assert.deepEqual(events, ["prepare", "stop", "start"]);
  assert.equal(
    fs.readFileSync(
      path.join(f.config.directory, "data/preserved.txt"),
      "utf8",
    ),
    "customer data",
  );
  assert.equal(
    message(
      path.join(f.config.hostRoot, "current.json"),
      f.config.key,
      "current",
    ).version,
    "1.0.1",
  );
  assert.equal(
    fs.readFileSync(path.join(f.config.directory, "environment.json"), "utf8"),
    "{}",
  );
});
test("requires a verified backup and rejects a changed configuration before stopping", async (t) => {
  const f = await fixture(t),
    plan = await planned(f),
    events = [],
    request = {
      ...f.command("INSTALL"),
      planId: plan.id,
      planHash: plan.planHash,
    };
  await assert.rejects(
    execute(f.config, request, { adapter: adapter(events) }),
    /BACKUP_REQUIRED/,
  );
  fs.writeFileSync(
    path.join(f.config.directory, "environment.json"),
    "changed",
  );
  await assert.rejects(
    execute(
      f.config,
      { ...request, backup: backup() },
      { adapter: adapter(events) },
    ),
    /PLAN_EXPIRED/,
  );
  assert.deepEqual(events, []);
});
test("blocks unapproved migrations and automatic preview installation", async (t) => {
  const f = await fixture(t, { migration: true }),
    plan = await planned(f),
    events = [];
  const request = {
    ...f.command("INSTALL"),
    planId: plan.id,
    planHash: plan.planHash,
    backup: backup(),
  };
  await assert.rejects(
    execute(f.config, request, { adapter: adapter(events) }),
    /MIGRATION_APPROVAL/,
  );
  await assert.rejects(
    execute(
      f.config,
      { ...request, approveMigrations: true, automatic: true },
      { adapter: adapter(events) },
    ),
    /MANUAL_APPROVAL/,
  );
  assert.deepEqual(events, []);
});
test("restores previous code after a failed health check without database changes", async (t) => {
  const f = await fixture(t),
    plan = await planned(f),
    events = [];
  const result = await execute(
    f.config,
    {
      ...f.command("INSTALL"),
      planId: plan.id,
      planHash: plan.planHash,
      backup: backup(),
    },
    {
      adapter: adapter(events),
      health: async (_c, v) => {
        if (v === "1.0.1") throw Error("UPDATE_HEALTH_FAILED");
      },
    },
  );
  assert.equal(result.phase, "ROLLED_BACK");
  assert.deepEqual(events, ["prepare", "stop", "start", "stop", "start"]);
  assert.equal(
    fs.existsSync(path.join(f.config.hostRoot, "current.json")),
    false,
  );
});
test("does not roll back a failed migration and blocks further installation", async (t) => {
  const f = await fixture(t, { migration: true }),
    plan = await planned(f),
    events = [];
  const result = await execute(
    f.config,
    {
      ...f.command("INSTALL"),
      planId: plan.id,
      planHash: plan.planHash,
      backup: backup(),
      approveMigrations: true,
    },
    {
      adapter: adapter(events, { migrationFails: true }),
      health: async () => {},
    },
  );
  assert.equal(result.phase, "RECOVERY_REQUIRED");
  assert.deepEqual(events, ["prepare", "stop", "migrate"]);
  await assert.rejects(
    execute(f.config, f.command("PLAN"), { request: f.request }),
    /RECOVERY_REQUIRED/,
  );
});
test("keeps completed requests idempotent and marks interrupted installs unknown", async (t) => {
  const f = await fixture(t),
    request = f.command("DOWNLOAD");
  writeJSON(
    path.join(f.config.queueDirectory, request.id + ".request.json"),
    seal(request, f.config.key, "request"),
  );
  await tick(f.config, { request: f.request });
  const initial = fs.readFileSync(
    path.join(f.config.queueDirectory, request.id + ".state.json"),
  );
  await tick(f.config, {
    request: async () => {
      throw Error("MUST_NOT_REPLAY");
    },
  });
  assert.equal(
    fs
      .readFileSync(
        path.join(f.config.queueDirectory, request.id + ".state.json"),
      )
      .equals(initial),
    true,
  );
  const interrupted = f.command("INSTALL");
  writeJSON(path.join(f.config.hostRoot, "running.json"), interrupted);
  await tick(f.config);
  assert.equal(
    message(
      path.join(f.config.queueDirectory, interrupted.id + ".state.json"),
      f.config.key,
      "state",
    ).phase,
    "RECOVERY_REQUIRED",
  );
});
