const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { inheritedEnvironment } = require("../native/environment.cjs");

function commandEnvironment(file, environment = process.env) {
  const inherited = inheritedEnvironment(environment);
  // Docker must use the operator's selected credential directory, including an
  // isolated public-image configuration in CI. Other commands keep the narrow
  // native allowlist; panel secrets are never inherited wholesale.
  if (file === "docker" && environment.DOCKER_CONFIG)
    inherited.DOCKER_CONFIG = environment.DOCKER_CONFIG;
  return inherited;
}

/** Execute fixed adapter commands; never accept command strings from a panel request. */
function run(file, args, { cwd, env = {}, logFile, timeout = 900000 } = {}) {
  return new Promise((resolve, reject) => {
    const log = fs.openSync(logFile, "a", 0o600);
    const child = spawn(file, args, {
      cwd,
      env: { ...commandEnvironment(file), ...env },
      shell: false,
      windowsHide: true,
      stdio: ["ignore", log, log],
    });
    fs.closeSync(log);
    const timer = setTimeout(() => {
      child.kill();
      reject(Error("UPDATE_COMMAND_TIMEOUT"));
    }, timeout);
    child.once("error", () => {
      clearTimeout(timer);
      reject(Error("UPDATE_COMMAND_FAILED"));
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve() : reject(Error("UPDATE_COMMAND_FAILED"));
    });
  });
}
async function health(
  config,
  version,
  commit,
  { request = fetch, timeout = 120000 } = {},
) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    try {
      const url = new URL(config.publicUrl);
      const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
      if (url.protocol !== "https:" && !(url.protocol === "http:" && local))
        throw Error("UPDATE_HEALTH_URL_INVALID");
      const response = await request(new URL("/api/status/build", url), {
        redirect: "error",
        signal: AbortSignal.timeout(3000),
      });
      const value = response.ok ? await response.json() : null;
      if (
        value?.version === version &&
        value.commit === commit &&
        value.healthy === true
      )
        return;
    } catch {
      /* Retry only the read-only health probe. */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error("UPDATE_HEALTH_FAILED");
}
module.exports = { run, health, commandEnvironment };
