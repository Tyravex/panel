const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const http = require("node:http");
const { fixture, root } = require("./fixtures.cjs");
const { enroll } = require("../enrollment.cjs");
const { configuration } = require("../configuration.cjs");
const { main } = require("../cli.cjs");
const { message, writeJSON, seal } = require("../protocol.cjs");
const { tick, heartbeat } = require("../runner.cjs");

test("a private signing key cannot be enrolled or copied as the public trust root", async (t) => {
  const f = await fixture(t),
    keyFile = path.join(f.config.directory, "private.pem");
  fs.writeFileSync(
    keyFile,
    f.keys.privateKey.export({ type: "pkcs8", format: "pem" }),
    { mode: 0o600 },
  );
  const directory = path.join(f.config.directory, "fresh");
  fs.mkdirSync(directory);
  assert.throws(
    () =>
      enroll({
        directory,
        publicKeyFile: keyFile,
        runtimeRoot: root,
        currentVersion: "1.0.0",
        currentCommit: "a".repeat(40),
      }),
    /UPDATE_SIGNATURE_INVALID/,
  );
  assert.equal(fs.existsSync(path.join(directory, ".panel-updater")), false);
});

test("enrolls native and Docker hosts without replacing operator data or an existing registration", async (t) => {
  const f = await fixture(t);
  for (const mode of ["native", "docker"]) {
    const directory = path.join(f.config.directory, mode);
    fs.mkdirSync(directory);
    if (mode === "native") {
      writeJSON(path.join(directory, "native.json"), {
        publicUrl: "http://127.0.0.1:19000",
      });
      writeJSON(path.join(directory, "environment.json"), {
        CUSTOM_SENTINEL: "preserved",
      });
    } else {
      fs.writeFileSync(
        path.join(directory, ".env"),
        "COMPOSE_PROJECT_NAME=tyravex-enroll-test\nCOMPOSE_FILE=compose.yml\nPANEL_PUBLIC_URL=http://127.0.0.1:19000\n",
        { mode: 0o600 },
      );
      writeJSON(path.join(directory, "compose.yml"), { services: {} });
    }
    const input = {
      directory,
      publicKeyFile: f.config.publicKeyFile,
      runtimeRoot: f.config.runtimeRoot,
      currentVersion: "1.0.0",
      currentCommit: "a".repeat(40),
      apply: false,
    };
    if (
      mode === "docker" &&
      process.platform !== "win32" &&
      ![0, 1000].includes(process.getuid())
    ) {
      assert.throws(() => enroll(input), /UPDATER_QUEUE_PERMISSIONS_REQUIRED/);
      assert.equal(
        fs.existsSync(path.join(directory, ".panel-updater")),
        false,
      );
      continue;
    }
    const enrolled = enroll(input),
      config = configuration(enrolled.configuration);
    assert.equal(config.mode, mode);
    assert.equal(config.currentVersion, "1.0.0");
    assert.throws(() => enroll(input), /ALREADY_ENROLLED/);
    if (mode === "native")
      assert.deepEqual(
        JSON.parse(fs.readFileSync(path.join(directory, "environment.json"))),
        { CUSTOM_SENTINEL: "preserved" },
      );
    else {
      assert.equal(
        fs
          .readFileSync(path.join(directory, ".env"), "utf8")
          .includes("compose.updater.yml"),
        false,
      );
      const overlay = JSON.parse(
        fs.readFileSync(path.join(directory, "compose.updater.yml")),
      );
      assert.equal(
        overlay.services.backend.volumes[0].target,
        "/panel-update-queue",
      );
      assert.equal(JSON.stringify(overlay).includes("docker.sock"), false);
      heartbeat(config);
      if (process.platform !== "win32" && process.getuid() === 0)
        assert.equal(
          fs.statSync(path.join(config.queueDirectory, "heartbeat.json")).uid,
          1000,
        );
    }
  }
});

test("host-only recovery before dispatch leaves a terminal tombstone that prevents later execution", async (t) => {
  const f = await fixture(t),
    server = http.createServer((_req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          version: "1.0.0",
          commit: "a".repeat(40),
          healthy: true,
        }),
      );
    });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const port = net.createServer();
  await new Promise((resolve) => port.listen(0, "127.0.0.1", resolve));
  const controlPort = port.address().port;
  await new Promise((resolve) => port.close(resolve));
  const keyFile = path.join(f.config.hostRoot, "bridge.key");
  fs.writeFileSync(keyFile, f.config.key, { mode: 0o600 });
  const hostFile = path.join(f.config.hostRoot, "host.json");
  writeJSON(hostFile, {
    ...f.config,
    keyFile,
    publicUrl: `http://127.0.0.1:${server.address().port}`,
    controlPort,
    packageManager: { file: process.execPath, prefix: [] },
  });
  const request = f.command("INSTALL");
  await main([
    "recover",
    "--config",
    hostFile,
    "--acknowledge-job",
    request.id,
    "--failed-version",
    "1.0.1",
    "--failed-operation",
    "INSTALL",
  ]);
  const stateFile = path.join(
    f.config.queueDirectory,
    request.id + ".state.json",
  );
  assert.equal(
    message(stateFile, f.config.key, "state").error,
    "UPDATE_RECOVERY_CONFIRMED",
  );
  writeJSON(
    path.join(f.config.queueDirectory, request.id + ".request.json"),
    seal(
      { ...request, planId: request.id, planHash: "a".repeat(64) },
      f.config.key,
      "request",
    ),
  );
  await tick(f.config, {
    download: () => {
      throw Error("MUST_NOT_EXECUTE");
    },
  });
  assert.equal(message(stateFile, f.config.key, "state").phase, "FAILED");
});
