const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { inheritedEnvironment } = require("../../native/environment.cjs");

function dockerReady() {
  return new Promise((resolve) => {
    const child = spawn("docker", ["info", "--format", "{{.ServerVersion}}"], {
      shell: false,
      windowsHide: true,
      stdio: "ignore",
      env: inheritedEnvironment(),
    });
    let done = false;
    const finish = (ready) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(ready);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(false);
    }, 5000);
    child.once("error", () => finish(false));
    child.once("close", (code) => finish(code === 0));
  });
}
async function readiness(config, probe = dockerReady) {
  try {
    fs.accessSync(config.queueDirectory, fs.constants.R_OK | fs.constants.W_OK);
  } catch {
    return "EXECUTOR_STORAGE_UNAVAILABLE";
  }
  if (Number(process.versions.node.split(".")[0]) < 22)
    return "EXECUTOR_NODE_UNSUPPORTED";
  if (config.mode === "docker" && !(await probe()))
    return "EXECUTOR_WAITING_DOCKER";
  return null;
}
function backoff(attempt) {
  return Math.min(60000, 2000 * 2 ** Math.min(attempt, 5));
}
function activeHeartbeat(config, now = Date.now()) {
  try {
    const beat = require("../protocol.cjs").message(
      path.join(config.queueDirectory, "heartbeat.json"),
      config.key,
      "heartbeat",
    );
    return beat.deploymentId === config.deploymentId &&
      typeof beat.updatedAt === "number" &&
      beat.updatedAt <= now + 30000 &&
      now - beat.updatedAt < 20000
      ? beat
      : null;
  } catch {
    return null;
  }
}
module.exports = { readiness, dockerReady, backoff, activeHeartbeat };
