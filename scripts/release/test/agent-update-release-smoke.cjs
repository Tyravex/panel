const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { CANARY_COMMAND } = require("./helpers/canary-heartbeat.cjs");
const {
  isolatedAgentStack,
  until,
} = require("./helpers/isolated-agent-stack.cjs");

/** Real published binaries and real Panel guards; only the one-shot candidate failure is injected. */
async function main() {
  const packageDirectory = path.resolve(
    process.env.TYRAVEX_TEST_PANEL_PACKAGE ||
      "local-data/rc11-panel-published-verification",
  );
  const artifacts = path.resolve(
    process.env.TYRAVEX_TEST_AGENT_ARTIFACTS ||
      "local-data/agent-update-smoke-artifacts",
  );
  const trusted = process.env.TYRAVEX_TEST_PANEL_KEY_FINGERPRINT;
  assert.match(
    trusted || "",
    /^[a-f0-9]{64}$/,
    "Supply the independently reviewed Panel public-key fingerprint",
  );
  const observationSeconds =
    require("../../installation/test/soak-observer.cjs").soakDuration(
      process.env.TYRAVEX_TEST_AGENT_SOAK_SECONDS,
    );
  const stack = await isolatedAgentStack(packageDirectory, trusted);
  const evidence = {
    sourceOverlay: stack.sourceOverlay,
    panel: stack.manifest.version,
    commit: stack.manifest.commit,
    initialAgent: "0.4.6",
    targetAgent: "0.5.0-rc.1",
    isolatedDocker: true,
    checks: [],
  };
  const record = (name, value = true) => {
    evidence.checks.push({ name, value });
    console.log(`PASS: ${name}`);
  };
  const engine = stack.engine;
  try {
    const node = await stack.api(
      "POST",
      "/nodes",
      { name: "Isolated signed Agent acceptance" },
      201,
    );
    assert(node.id && node.token);
    const input = path.join(stack.root, "agent-input");
    fs.mkdirSync(input);
    for (const [label, version] of [
      ["old", "0.4.6"],
      ["new", "0.5.0-rc.1"],
    ]) {
      const name = `tyravex-agent-v${version}-linux-amd64.tar.gz`;
      const bytes = fs.readFileSync(path.join(artifacts, label, name));
      const expected = fs
        .readFileSync(path.join(artifacts, label, "SHA256SUMS"), "utf8")
        .split(/\r?\n/)
        .find((line) => line.endsWith(name))
        ?.split(/\s+/)[0];
      assert.match(expected || "", /^[a-f0-9]{64}$/);
      assert.equal(
        crypto.createHash("sha256").update(bytes).digest("hex"),
        expected,
      );
      fs.writeFileSync(path.join(input, `${label}.tar.gz`), bytes);
    }
    // Agent trust is copied from the independently reviewed source, never accepted from a download.
    const agentTrust = path.resolve(
      process.env.TYRAVEX_TEST_AGENT_PUBLIC_KEY ||
        "../agent/deployment/agent-update-public.pub",
    );
    const key = fs.readFileSync(agentTrust);
    assert.equal(
      crypto
        .createHash("sha256")
        .update(
          crypto.createPublicKey(key).export({ type: "spki", format: "der" }),
        )
        .digest("hex"),
      "ca7b2e5e4e280d38d6b6d9ba92a58a580adece30f50d3c2873600537397a6e6f",
    );
    fs.writeFileSync(path.join(input, "public.pem"), key);
    console.log(
      "Preparing disposable verified TLS for the service-enabled Agent.",
    );
    engine(["mkdir", "-p", "/test/tls"]);
    engine([
      "openssl",
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "2",
      "-subj",
      "/CN=Tyravex isolated acceptance",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      "/test/tls/key.pem",
      "-out",
      "/test/tls/ca.pem",
    ]);
    const tls = path.join(stack.root, "tls");
    stack.docker(["cp", `${stack.id()}:/test/tls`, tls]);
    fs.copyFileSync(
      path.join(__dirname, "helpers/tls-loopback-proxy.cjs"),
      path.join(tls, "proxy.cjs"),
    );
    const backend = stack.compose(["ps", "-q", "backend"]);
    // Keep the backend's dropped capabilities intact. Its existing user writes its own fixture files.
    // The ephemeral private TLS key travels over stdin, never process arguments or logs.
    stack.run(
      "docker",
      [
        "exec",
        "-i",
        backend,
        "node",
        "-e",
        "const fs=require('node:fs');let body='';process.stdin.on('data',part=>body+=part);process.stdin.on('end',()=>{fs.mkdirSync('/tmp/acceptance-tls',{mode:0o700});for(const [name,value] of Object.entries(JSON.parse(body)))fs.writeFileSync('/tmp/acceptance-tls/'+name,value,{mode:0o600});});",
      ],
      {
        input: JSON.stringify(
          Object.fromEntries(
            ["key.pem", "ca.pem", "proxy.cjs"].map((name) => [
              name,
              fs.readFileSync(path.join(tls, name), "utf8"),
            ]),
          ),
        ),
      },
    );
    stack.docker([
      "exec",
      "-d",
      backend,
      "node",
      "/tmp/acceptance-tls/proxy.cjs",
    ]);
    console.log("Disposable TLS proxy started.");
    const localToken = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(
      path.join(input, "config.yml"),
      [
        "panel:",
        '  url: "https://127.0.0.1:18443"',
        '  ca_file: "/test/tls/ca.pem"',
        "node:",
        `  id: ${JSON.stringify(node.id)}`,
        `  token: ${JSON.stringify(node.token)}`,
        "heartbeat:",
        '  interval: "5s"',
        "docker:",
        "  enabled: true",
        '  host: "unix:///var/run/docker.sock"',
        "api:",
        '  listen: "127.0.0.1:18080"',
        `  token: ${JSON.stringify(localToken)}`,
        "services:",
        "  enabled: true",
        '  state_directory: "/test/service-state"',
        "",
      ].join("\n"),
      { mode: 0o600 },
    );
    // A real service process must retain its PID, start timestamp, restart count and persisted data.
    stack.docker([
      "image",
      "save",
      "-o",
      path.join(input, "busybox.tar"),
      "busybox:1.37",
    ]);
    engine(["mkdir", "-p", "/test/input"]);
    stack.docker(["cp", input + "/.", `${stack.id()}:/test/input`]);
    engine([
      "sh",
      "-ec",
      "mkdir -p /test/initial /test/tool /test/work /test/state; tar -xzf /test/input/old.tar.gz -C /test/initial; tar -xzf /test/input/new.tar.gz -C /test/tool; cp /test/input/config.yml /test/work/config.yml; chmod 700 /test /test/initial /test/tool /test/work /test/state; chmod 600 /test/work/config.yml; docker load -i /test/input/busybox.tar >/dev/null",
    ]);
    engine([
      "docker",
      "run",
      "-d",
      "--name",
      "acceptance-canary",
      "-v",
      "acceptance-data:/data",
      "busybox:1.37",
      "sh",
      "-c",
      CANARY_COMMAND,
    ]);
    const inspectCanary = () => {
      const value = JSON.parse(
        engine(["docker", "inspect", "acceptance-canary"]),
      )[0];
      return {
        running: value.State.Running,
        pid: value.State.Pid,
        startedAt: value.State.StartedAt,
        restartCount: value.RestartCount,
      };
    };
    const before = inspectCanary();
    assert(before.running);
    const configHash = engine(["sha256sum", "/test/work/config.yml"]).split(
      /\s+/,
    )[0];
    const updaterArgs = [
      "/test/tool/tyravex-agent-updater",
      "-config",
      "/test/work/config.yml",
      "-initial",
      "/test/initial",
      "-state",
      "/test/state",
      "-public-key",
      "/test/input/public.pem",
    ];
    stack.docker([
      "exec",
      "-d",
      stack.id(),
      "sh",
      "-ec",
      `exec ${updaterArgs.join(" ")} >/test/updater.log 2>&1`,
    ]);
    const route = `/nodes/${node.id}/agent-updates`;
    const status = () => stack.api("GET", route);
    await until("old Agent and supervisor connected", async () => {
      const value = await status();
      return (
        value.connected &&
        value.workerConnected &&
        value.currentVersion === "0.4.6" &&
        value
      );
    });
    record(
      "published 0.4.6 process and independent supervisor connect to real Panel",
    );
    let lockDenied = false;
    try {
      engine(updaterArgs);
    } catch {
      lockDenied = true;
    }
    assert(
      lockDenied,
      "A second updater must not acquire the release directory",
    );
    record("exclusive supervisor lock");
    await stack.api("PATCH", route + "/settings", {
      channel: "testing",
      automaticChecks: true,
      notifyUpdates: false,
    });
    const release = await stack.api("POST", route + "/check");
    assert.equal(release.latest.version, "0.5.0-rc.1");
    assert.equal(release.latest.signedPackage, true);
    record("official release discovery and signed-package readiness");
    // Kill only the newly switched candidate, identified by its exact executable path.
    // This leaves the supervisor, previous release and nested service containers untouched.
    const failureScript = [
      "set -eu",
      "while :; do",
      'if grep -Eq "\\\"phase\\\":\\\"(RESTARTING|HEALTH_CHECK)\\\"" /test/state/active.json; then',
      'target=$(sed -n \'s/.*"directory":"\\([^"]*\\)".*/\\1/p\' /test/state/active.json)',
      'case "$target" in /test/state/release-0.5.0-rc.1-*) ;; *) exit 9;; esac',
      "for attempt in $(seq 1 500); do",
      "for executable in /proc/[0-9]*/exe; do",
      'if [ "$(readlink "$executable" 2>/dev/null || true)" = "$target/tyravex-agent" ]; then',
      'pid=${executable#/proc/}; pid=${pid%/exe}; kill -KILL "$pid"; echo injected >/test/failure-injected; exit 0',
      "fi; done; sleep 0.02; done; exit 10; fi; sleep 0.02; done",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(input, "fail-candidate.sh"), failureScript);
    stack.docker([
      "cp",
      path.join(input, "fail-candidate.sh"),
      `${stack.id()}:/test/fail-candidate.sh`,
    ]);
    stack.docker(["exec", "-d", stack.id(), "sh", "/test/fail-candidate.sh"]);
    const plan = await stack.api("POST", route + "/plan");
    assert.equal(plan.previousVersion, "0.4.6");
    assert.equal(plan.version, "0.5.0-rc.1");
    const failed = await stack.api("POST", route + "/install", {
      token: plan.token,
      confirmationPassword: stack.password,
    });
    const rollback = await until(
      "verified real rollback",
      async () => {
        const value = await status(),
          operation = value.operations.find((item) => item.id === failed.id);
        return (
          operation?.phase === "ROLLED_BACK" &&
          value.connected &&
          value.currentVersion === "0.4.6" &&
          operation
        );
      },
      240000,
    );
    assert.equal(rollback.status, "FAILED");
    assert.equal(rollback.errorCode, "HEALTH_FAILED");
    assert.equal(engine(["cat", "/test/failure-injected"]), "injected");
    record(
      "candidate failure rolls back to connected 0.4.6 with durable failed-operation history",
    );
    const retryPlan = await stack.api("POST", route + "/plan");
    const operation = await stack.api("POST", route + "/install", {
      token: retryPlan.token,
      confirmationPassword: stack.password,
    });
    const completed = await until(
      "verified real signed update",
      async () => {
        const value = await status(),
          row = value.operations.find((item) => item.id === operation.id);
        return (
          row?.status === "SUCCEEDED" &&
          value.connected &&
          value.currentVersion === "0.5.0-rc.1" &&
          row
        );
      },
      240000,
    );
    assert.equal(completed.phase, "COMPLETED");
    assert.equal(completed.progress, 100);
    assert(completed.events.some((event) => event.phase === "VERIFYING"));
    assert(completed.events.some((event) => event.phase === "HEALTH_CHECK"));
    record(
      "published signed 0.5.0-rc.1 downloads, verifies, switches, reconnects and passes health",
    );
    const journal = JSON.parse(engine(["cat", "/test/state/active.json"]));
    assert.equal(journal.version, "0.5.0-rc.1");
    for (const binary of [
      "tyravex-agent",
      "tyravex-workspace-linux-amd64",
      "tyravex-sftp-linux-amd64",
    ])
      engine(["test", "-x", `${journal.directory}/${binary}`]);
    record("matching executable workspace and SFTP helpers are present");
    assert.deepEqual(inspectCanary(), before);
    assert.equal(
      engine(["docker", "exec", "acceptance-canary", "cat", "/data/marker"]),
      "preserved",
    );
    assert.equal(
      engine(["sha256sum", "/test/work/config.yml"]).split(/\s+/)[0],
      configHash,
    );
    record(
      "service process identity, persisted data, node token and configuration remain unchanged",
    );
    const afterRefresh = await status();
    assert(
      afterRefresh.operations.some(
        (row) => row.id === failed.id && row.phase === "ROLLED_BACK",
      ),
    );
    assert(
      afterRefresh.operations.some(
        (row) => row.id === operation.id && row.status === "SUCCEEDED",
      ),
    );
    record("both outcomes survive independent history reads");
    if (process.env.TYRAVEX_TEST_SERVICE_ACCEPTANCE === "1")
      evidence.services =
        await require("./helpers/service-release-acceptance.cjs").serviceReleaseAcceptance(
          stack,
          node.id,
          record,
        );
    evidence.result = "PASSED";
    fs.writeFileSync(
      path.join(stack.reportDirectory, "acceptance.json"),
      JSON.stringify(evidence, null, 2),
    );
    if (observationSeconds)
      await require("./helpers/observe-agent-stack.cjs").observeAgentStack(
        stack,
        node.id,
        before,
        observationSeconds,
      );
  } catch (error) {
    evidence.result = "FAILED";
    evidence.error = error.message;
    try {
      fs.writeFileSync(
        path.join(stack.reportDirectory, "updater.log"),
        engine(["cat", "/test/updater.log"]).replace(
          /[a-f0-9]{64}/g,
          "[redacted]",
        ),
      );
    } catch {
      /* No daemon may have started yet. */
    }
    try {
      stack.docker([
        "cp",
        `${stack.compose(["ps", "-q", "backend"])}:/tmp/acceptance-tls/http-status.jsonl`,
        path.join(stack.reportDirectory, "agent-http-status.jsonl"),
      ]);
    } catch {
      /* The TLS fixture may not have received an HTTP request yet. */
    }
    throw error;
  } finally {
    evidence.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(stack.reportDirectory, "result.json"),
      JSON.stringify(evidence, null, 2),
    );
    await stack.cleanup();
    console.log(`Owned test stack removed. Report: ${stack.reportDirectory}`);
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
