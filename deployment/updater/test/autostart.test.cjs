const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { fixture, root, owned } = require("./fixtures.cjs");
const { bundle, verifyBundle } = require("../autostart/bundle.cjs");
const {
  readiness,
  backoff,
  activeHeartbeat,
} = require("../autostart/readiness.cjs");
const { logEvent } = require("../autostart/logs.cjs");
const { heartbeat } = require("../runner.cjs");
const { writeJSON } = require("../protocol.cjs");
const { spawn } = require("node:child_process");
const net = require("node:net");

test("standalone runtime prepares a signed archive with its own dependency, outside the source checkout", async (t) => {
  const f = await fixture(t),
    runtime = bundle(f.config, root);
  assert.equal(verifyBundle(runtime), runtime);
  assert.equal(fs.existsSync(path.join(runtime, ".git")), false);
  assert.equal(fs.existsSync(path.join(runtime, ".env")), false);
  const zip = createRequire(path.join(runtime, "apps/backend/package.json"))(
    "jszip",
  );
  assert.ok((await zip.loadAsync(f.archive)).file("release.json"));
  const assets = owned(t);
  for (const [name, bytes] of Object.entries({
    "manifest.json": f.manifestBytes,
    signature: f.signature,
    "archive.zip": f.archive,
  }))
    fs.writeFileSync(path.join(assets, name), bytes);
  await require(
    path.join(runtime, "scripts/release/prepare-update.cjs"),
  ).prepareUpdate({
    manifestPath: path.join(assets, "manifest.json"),
    signaturePath: path.join(assets, "signature"),
    publicKeyPath: f.config.publicKeyFile,
    artifactPath: path.join(assets, "archive.zip"),
    destination: path.join(assets, "verified"),
  });
  assert.equal(fs.existsSync(path.join(assets, "verified/release.json")), true);
  fs.appendFileSync(
    path.join(runtime, "deployment/updater/cli.cjs"),
    "\n// changed",
  );
  assert.throws(() => verifyBundle(runtime), /AUTOSTART_RUNTIME_CHANGED/);
});

test("waiting for Docker does not claim readiness and publishes a signed dependency state", async (t) => {
  const f = await fixture(t);
  f.config.mode = "docker";
  assert.equal(
    await readiness(f.config, async () => false),
    "EXECUTOR_WAITING_DOCKER",
  );
  assert.equal(await readiness(f.config, async () => true), null);
  f.config.runtimeStatus = {
    reason: "EXECUTOR_WAITING_DOCKER",
    managed: true,
    retryAt: Date.now() + 5000,
  };
  heartbeat(f.config);
  const beat = activeHeartbeat(f.config);
  assert.equal(beat.ready, false);
  assert.equal(beat.reason, "EXECUTOR_WAITING_DOCKER");
  assert.equal(beat.managed, true);
  assert.equal(activeHeartbeat(f.config, Date.now() + 30000), null);
});

test("native readiness avoids Docker and retry delays stay bounded", async (t) => {
  const f = await fixture(t);
  assert.equal(
    await readiness(f.config, () => {
      throw Error("must not probe");
    }),
    null,
  );
  assert.equal(backoff(0), 2000);
  assert.equal(backoff(2), 8000);
  assert.equal(backoff(100), 60000);
});

test("supervisor logs rotate and reject arbitrary output or secrets", async (t) => {
  const f = await fixture(t);
  for (let index = 0; index < 12; index++)
    logEvent(f.config, "EXECUTOR_READY", { limit: 1, retain: 2 });
  const logs = fs
    .readdirSync(f.config.hostRoot)
    .filter((n) => n.startsWith("executor.log"));
  assert.deepEqual(logs.sort(), [
    "executor.log",
    "executor.log.1",
    "executor.log.2",
  ]);
  assert.throws(
    () => logEvent(f.config, "TOKEN=secret\n"),
    /AUTOSTART_LOG_EVENT_INVALID/,
  );
  assert.equal(
    fs
      .readFileSync(path.join(f.config.hostRoot, "executor.log"), "utf8")
      .includes(f.config.key),
    false,
  );
});

test("Windows definitions are hidden, use the account login trigger and never weaken execution policy", async (t) => {
  const f = await fixture(t),
    windows = require("../autostart/windows.cjs");
  let script;
  const execute = (_file, args, options) => {
    assert.equal("PSModulePath" in options.env, false);
    script = Buffer.from(args.at(-1), "base64").toString("utf16le");
    return { status: 0, stdout: "" };
  };
  const result = windows.install(f.config, root, execute);
  assert.equal(result.manager, "windows-task");
  assert.ok(script.includes("-AtLogOn -User $account"));
  assert.ok(script.includes("-LogonType Interactive -RunLevel Limited"));
  assert.ok(script.includes("-MultipleInstances IgnoreNew"));
  assert.ok(script.includes("-ExecutionTimeLimit ([TimeSpan]::Zero)"));
  assert.equal(
    /ExecutionPolicy|Password|RunLevel Highest/i.test(script),
    false,
  );
  const launcher = fs.readFileSync(
    windows.definition(f.config, root).launcher,
    "utf16le",
  );
  assert.ok(launcher.includes(", 0, True)"));
  assert.ok(launcher.includes("supervise.cjs"));
  assert.throws(
    () => windows.definition(f.config, root, "bad%USER%path"),
    /AUTOSTART_PATH_UNSUPPORTED/,
  );
});

test("systemd definition has bounded restarts and escapes systemd expansion syntax", async (t) => {
  const f = await fixture(t),
    linux = require("../autostart/linux.cjs");
  const unit = linux.definition(f.config, "/opt/Tyravex % $test");
  assert.ok(unit.body.includes("Restart=on-failure"));
  assert.ok(unit.body.includes("StartLimitBurst=5"));
  assert.ok(unit.body.includes("WantedBy=multi-user.target"));
  assert.ok(unit.body.includes("%% $$test"));
  assert.equal(unit.body.includes("docker.sock"), false);
  assert.throws(() => linux.unitQuote("a\nb"), /AUTOSTART_PATH_UNSUPPORTED/);
});

test("autostart management refuses to interrupt a running update", async (t) => {
  const f = await fixture(t),
    keyFile = path.join(f.config.hostRoot, "bridge.key");
  fs.writeFileSync(keyFile, f.config.key, { mode: 0o600 });
  const file = path.join(f.config.hostRoot, "host.json");
  writeJSON(file, {
    ...f.config,
    keyFile,
    packageManager: { file: process.execPath, prefix: [] },
  });
  writeJSON(path.join(f.config.hostRoot, "autostart.json"), {
    deploymentId: f.config.deploymentId,
  });
  heartbeat(f.config, true);
  await assert.rejects(
    () => require("../autostart/index.cjs").manage(file, "stop"),
    /AUTOSTART_EXECUTOR_BUSY/,
  );
  await assert.rejects(
    () => require("../autostart/index.cjs").manage(file, "remove"),
    /AUTOSTART_EXECUTOR_BUSY/,
  );
  await assert.rejects(
    () => require("../autostart/index.cjs").upgrade(file, root),
    /AUTOSTART_EXECUTOR_BUSY/,
  );
});

test("runtime staging stays inside the private executor namespace", async (t) => {
  const f = await fixture(t);
  assert.throws(
    () => bundle(f.config, root, "../outside"),
    /AUTOSTART_RUNTIME_TARGET_INVALID/,
  );
  const target = bundle(
    f.config,
    root,
    "executor-next-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  );
  assert.equal(path.dirname(target), f.config.hostRoot);
  assert.equal(verifyBundle(target), target);
});

test("runtime upgrades never terminate a manually started executor", async (t) => {
  const f = await fixture(t),
    keyFile = path.join(f.config.hostRoot, "bridge.key");
  fs.writeFileSync(keyFile, f.config.key, { mode: 0o600 });
  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  t.after(() => listener.close());
  const file = path.join(f.config.hostRoot, "host.json");
  writeJSON(file, {
    ...f.config,
    keyFile,
    controlPort: listener.address().port,
    packageManager: { file: process.execPath, prefix: [] },
  });
  heartbeat(f.config, false);
  await assert.rejects(
    () => require("../autostart/index.cjs").upgrade(file, root),
    /AUTOSTART_MANUAL_EXECUTOR_ACTIVE/,
  );
  assert.equal(fs.existsSync(path.join(f.config.hostRoot, "executor")), false);
});

test(
  "real standalone supervisor adopts an existing executor and restarts its own failed worker",
  { timeout: 35000 },
  async (t) => {
    const f = await fixture(t),
      runtime = bundle(f.config, root);
    const listener = net.createServer();
    await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
    const controlPort = listener.address().port;
    await new Promise((resolve) => listener.close(resolve));
    const keyFile = path.join(f.config.hostRoot, "bridge.key");
    fs.writeFileSync(keyFile, f.config.key, { mode: 0o600 });
    const file = path.join(f.config.hostRoot, "host.json");
    writeJSON(file, {
      ...f.config,
      keyFile,
      controlPort,
      runtimeRoot: runtime,
      packageManager: { file: process.execPath, prefix: [] },
    });
    const launch = () =>
      spawn(
        process.execPath,
        [
          path.join(runtime, "deployment/updater/autostart/supervise.cjs"),
          file,
        ],
        { windowsHide: true, stdio: "ignore" },
      );
    const waitFor = async (condition) => {
      const until = Date.now() + 14000;
      while (Date.now() < until) {
        const value = condition();
        if (value) return value;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw Error("Supervisor fixture did not become ready");
    };
    const first = launch();
    let second, worker;
    try {
      worker = await waitFor(() => {
        const beat = activeHeartbeat(f.config);
        return beat?.ready && beat.managed ? beat : null;
      });
      assert.ok(worker.pid > 0 && worker.pid !== process.pid);
      second = launch();
      await waitFor(() =>
        fs
          .readFileSync(path.join(f.config.hostRoot, "executor.log"), "utf8")
          .includes("EXISTING_EXECUTOR_ACTIVE"),
      );
      assert.equal(activeHeartbeat(f.config).pid, worker.pid);
      const adoptedSupervisorClosed = new Promise((resolve) =>
        second.once("close", resolve),
      );
      second.kill("SIGTERM");
      await adoptedSupervisorClosed;
      assert.equal(
        require("../autostart/shutdown.cjs").requested(f.config),
        false,
      );
      second = undefined;
      process.kill(worker.pid, "SIGTERM");
      const old = worker.pid;
      worker = await waitFor(() => {
        const beat = activeHeartbeat(f.config);
        return beat?.pid !== old && beat?.ready ? beat : null;
      });
      assert.notEqual(worker.pid, old);
    } finally {
      // Only PIDs authenticated by this disposable fixture's own key are terminated.
      second?.kill("SIGTERM");
      first.kill("SIGTERM");
      const beat = activeHeartbeat(f.config);
      if (beat?.pid && beat.pid !== process.pid) {
        try {
          process.kill(beat.pid, "SIGTERM");
        } catch {}
      }
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
  },
);
