const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { configuration } = require("../configuration.cjs");
const { activeHeartbeat, backoff } = require("./readiness.cjs");
const { logEvent } = require("./logs.cjs");
const { inheritedEnvironment } = require("../../native/environment.cjs");

function listening(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(1500, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}
async function supervise(file) {
  const config = configuration(file);
  let stopping = false,
    child,
    failures = 0,
    last;
  const event = (value) => {
    if (last !== value) {
      logEvent(config, value);
      last = value;
    }
  };
  const stop = () => {
    stopping = true;
    // An adopting supervisor must never stop a worker owned by another process.
    if (child) require("./shutdown.cjs").request(config);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    while (!stopping) {
      if (require("./shutdown.cjs").requested(config)) break;
      if (await listening(config.controlPort)) {
        event(
          activeHeartbeat(config)
            ? "EXISTING_EXECUTOR_ACTIVE"
            : "EXECUTOR_PORT_IN_USE",
        );
        await wait(5000);
        continue;
      }
      event("MANAGED_EXECUTOR_STARTING");
      const started = Date.now();
      await new Promise((resolve) => {
        child = spawn(
          process.execPath,
          [path.resolve(__dirname, "../cli.cjs"), "run", "--config", file],
          {
            cwd: config.directory,
            shell: false,
            windowsHide: true,
            stdio: "ignore",
            env: { ...inheritedEnvironment(), TYRAVEX_UPDATER_MANAGED: "1" },
          },
        );
        child.once("error", resolve);
        child.once("close", resolve);
      });
      child = undefined;
      if (stopping || require("./shutdown.cjs").requested(config)) break;
      failures = Date.now() - started > 60000 ? 0 : failures + 1;
      event("EXECUTOR_RESTART_PENDING");
      await wait(backoff(failures));
    }
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
    event("SUPERVISOR_STOPPED");
  }
}
module.exports = { supervise, listening };
if (require.main === module)
  supervise(process.argv[2]).catch(() => {
    console.error("AUTOSTART_SUPERVISOR_FAILED");
    process.exitCode = 1;
  });
