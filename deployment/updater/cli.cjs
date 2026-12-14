const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { configuration, current } = require("./configuration.cjs");
const { tick, heartbeat } = require("./runner.cjs");
const { enroll } = require("./enrollment.cjs");

function argumentsFor(args) {
  const [command, ...rest] = args,
    options = {};
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i],
      names = {
        "--directory": "directory",
        "--public-key-file": "publicKeyFile",
        "--runtime-root": "runtimeRoot",
        "--current-version": "currentVersion",
        "--current-commit": "currentCommit",
        "--control-port": "controlPort",
        "--config": "file",
        "--acknowledge-job": "job",
        "--failed-version": "failedVersion",
        "--failed-operation": "failedOperation",
        "--source-root": "sourceRoot",
      };
    if (flag === "--apply-config" || flag === "--once") {
      if (options[flag]) throw Error("UPDATER_ARGUMENTS_INVALID");
      options[flag] = true;
      continue;
    }
    if (!names[flag] || !rest[i + 1] || options[names[flag]])
      throw Error("UPDATER_ARGUMENTS_INVALID");
    options[names[flag]] = rest[++i];
  }
  return { command, options };
}
async function main(args) {
  const { command, options } = argumentsFor(args);
  if (command === "diagnose" && options.file) {
    console.log(
      JSON.stringify(
        await require("./autostart/index.cjs").diagnose(options.file),
      ),
    );
    return;
  }
  if (command === "install-autostart" && options.file) {
    console.log(
      JSON.stringify(
        require("./autostart/index.cjs").install(
          options.file,
          options.sourceRoot,
        ),
      ),
    );
    return;
  }
  if (command === "upgrade-autostart" && options.file) {
    console.log(
      JSON.stringify(
        await require("./autostart/index.cjs").upgrade(
          options.file,
          options.sourceRoot,
        ),
      ),
    );
    return;
  }
  const lifecycle = /^(start|stop|status|remove)-autostart$/.exec(
    command || "",
  );
  if (lifecycle && options.file) {
    console.log(
      JSON.stringify(
        await require("./autostart/index.cjs").manage(
          options.file,
          lifecycle[1],
        ),
      ),
    );
    return;
  }
  if (command === "configure") {
    if (options.controlPort) options.controlPort = Number(options.controlPort);
    console.log(
      JSON.stringify(
        enroll({ ...options, apply: !!options["--apply-config"] }),
      ),
    );
    return;
  }
  if (!["run", "recover"].includes(command) || !options.file)
    throw Error(
      "Usage: cli.cjs configure --directory absolute-path --runtime-root source-with-dependencies --public-key-file release.pem --current-version version --current-commit sha [--apply-config]; or run --config absolute-host.json [--once]",
    );
  const config = configuration(options.file);
  // A fixed loopback listener gives the executor a process-lifetime singleton.
  // It exposes no control or installation API and never accepts credentials.
  const singleton = http.createServer((request, response) => {
    response.writeHead(404);
    response.end();
  });
  await new Promise((resolve, reject) => {
    singleton.once("error", reject);
    singleton.listen(config.controlPort, "127.0.0.1", resolve);
  });
  if (command === "recover") {
    try {
      const { idPattern, readJSON, message } = require("./protocol.cjs");
      if (!idPattern.test(options.job || ""))
        throw Error("UPDATER_RECOVERY_ACK_REQUIRED");
      const currentVersion = current(config);
      await require("./commands.cjs").health(
        config,
        currentVersion.version,
        currentVersion.commit,
      );
      const marker = path.join(config.hostRoot, "recovery-required.json");
      const receipt = fs.existsSync(marker)
        ? message(marker, config.key, "recovery")
        : null;
      const pending = path.join(config.hostRoot, "running.json");
      const prior = fs.existsSync(pending) ? readJSON(pending) : null;
      const stateFile = path.join(
        config.queueDirectory,
        options.job + ".state.json",
      );
      const state = fs.existsSync(stateFile)
        ? message(stateFile, config.key, "state")
        : null;
      const requestFile = path.join(
        config.queueDirectory,
        options.job + ".request.json",
      );
      if (
        receipt?.id !== options.job &&
        prior?.id !== options.job &&
        state?.phase !== "RECOVERY_REQUIRED" &&
        (fs.existsSync(requestFile) ||
          !options.failedVersion ||
          !options.failedOperation)
      )
        throw Error("UPDATER_RECOVERY_RECEIPT_REQUIRED");
      let request;
      if (fs.existsSync(requestFile))
        request = message(requestFile, config.key, "request");
      else {
        // An expired backend lease can precede filesystem dispatch. A host-only,
        // explicit tombstone prevents that job from ever executing afterwards.
        const protocol = require("./protocol.cjs");
        if (
          !protocol.versionPattern.test(options.failedVersion || "") ||
          !protocol.operations.includes(options.failedOperation)
        )
          throw Error("UPDATER_RECOVERY_TARGET_REQUIRED");
        request = {
          format: 1,
          deploymentId: config.deploymentId,
          id: options.job,
          operation: options.failedOperation,
          version: options.failedVersion,
        };
      }
      require("./runner.cjs").writeState(config, request, "FAILED", {
        error: "UPDATE_RECOVERY_CONFIRMED",
      });
      if (receipt)
        fs.renameSync(
          marker,
          path.join(
            config.hostRoot,
            `recovered-${options.job}-${Date.now()}.json`,
          ),
        );
      if (prior)
        fs.renameSync(
          pending,
          path.join(
            config.hostRoot,
            `interrupted-${options.job}-${Date.now()}.json`,
          ),
        );
      console.log("UPDATE_RECOVERY_CONFIRMED");
      return;
    } finally {
      singleton.close();
    }
  }
  const { readiness, backoff } = require("./autostart/readiness.cjs");
  const { logEvent } = require("./autostart/logs.cjs");
  config.runtimeStatus = {
    reason: null,
    managed: process.env.TYRAVEX_UPDATER_MANAGED === "1",
  };
  let nextProbe = 0,
    failures = 0;
  let stopped = false,
    busy = false;
  const timer = setInterval(() => heartbeat(config, busy), 5000);
  timer.unref();
  const stop = () => {
    stopped = true;
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    do {
      if (require("./autostart/shutdown.cjs").requested(config)) break;
      if (Date.now() >= nextProbe) {
        const reason = await readiness(config);
        if (reason !== config.runtimeStatus.reason)
          logEvent(config, reason || "EXECUTOR_READY");
        config.runtimeStatus.reason = reason;
        failures = reason ? failures + 1 : 0;
        nextProbe = Date.now() + (reason ? backoff(failures) : 10000);
        config.runtimeStatus.retryAt = reason ? nextProbe : undefined;
      }
      if (!config.runtimeStatus.reason) {
        busy = true;
        await tick(config);
        busy = false;
      } else heartbeat(config, false);
      if (!options["--once"] && !stopped)
        await new Promise((resolve) => setTimeout(resolve, 2000));
    } while (
      !options["--once"] &&
      !stopped &&
      !require("./autostart/shutdown.cjs").requested(config)
    );
  } finally {
    clearInterval(timer);
    singleton.close();
  }
}
module.exports = { main, argumentsFor };
if (require.main === module)
  main(process.argv.slice(2)).catch((error) => {
    console.error(
      /^[A-Z][A-Z0-9_]{1,99}$/.test(error.message)
        ? error.message
        : "UPDATER_START_FAILED",
    );
    process.exitCode = 1;
  });
