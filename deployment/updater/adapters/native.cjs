const path = require("node:path");
const { readJSON, writeJSON, safePath } = require("../protocol.cjs");
const launcher = require("../../native/launcher.cjs");
async function prepare(config, release, manifest, run, logFile) {
  const pm = config.packageManager;
  const env = {
    DATABASE_URL: "postgresql://build:unused@127.0.0.1:1/build",
    REDIS_URL: "redis://127.0.0.1:1",
    NODE_ENV: "development",
    COREPACK_ENABLE_AUTO_PIN: "0",
  };
  await run(pm.file, [...pm.prefix, "install", "--frozen-lockfile"], {
    cwd: release,
    env,
    logFile,
  });
  await run(pm.file, [...pm.prefix, "--filter", "backend", "prisma:generate"], {
    cwd: release,
    env,
    logFile,
  });
  return { runtimeDirectory: release };
}
async function stop(config) {
  await launcher.stop(config.directory);
}
async function migrate(config, prepared, run, logFile) {
  const env = readJSON(
      safePath(path.join(config.directory, "environment.json")),
      65536,
    ),
    pm = config.packageManager;
  await run(
    pm.file,
    [
      ...pm.prefix,
      "--filter",
      "backend",
      "exec",
      "prisma",
      "migrate",
      "deploy",
    ],
    { cwd: prepared.runtimeDirectory, env, logFile },
  );
}
async function start(config, prepared) {
  const file = path.join(config.directory, "native.json"),
    value = readJSON(file);
  const runtimeDirectory =
    prepared.runtimeDirectory || path.join(config.directory, "runtime");
  writeJSON(file, { ...value, runtimeDirectory });
  await launcher.start(config.directory);
}
module.exports = { prepare, stop, migrate, start };
