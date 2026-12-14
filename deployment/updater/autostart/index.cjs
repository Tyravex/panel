const fs = require("node:fs");
const path = require("node:path");
const { configuration } = require("../configuration.cjs");
const { readJSON, writeJSON, safePath } = require("../protocol.cjs");
const { bundle, verifyBundle } = require("./bundle.cjs");
const { activeHeartbeat, readiness } = require("./readiness.cjs");

function adapter() {
  if (!["win32", "linux"].includes(process.platform))
    throw Error("AUTOSTART_PLATFORM_UNSUPPORTED");
  return require(
    process.platform === "win32" ? "./windows.cjs" : "./linux.cjs",
  );
}
async function diagnose(file) {
  const config = configuration(file),
    beat = activeHeartbeat(config);
  const metadataFile = path.join(config.hostRoot, "autostart.json");
  let autostart = { installed: false };
  if (fs.existsSync(metadataFile)) {
    const metadata = readJSON(metadataFile);
    if (metadata.deploymentId !== config.deploymentId)
      throw Error("AUTOSTART_IDENTITY_CHANGED");
    try {
      autostart = {
        installed: false,
        manager: metadata.manager,
        ...adapter().manage(
          config,
          verifyBundle(path.join(config.hostRoot, "executor")),
          "status",
        ),
      };
    } catch {
      autostart = { installed: false, error: "AUTOSTART_STATUS_UNAVAILABLE" };
    }
  }
  return {
    configured: true,
    mode: config.mode,
    nodeSupported: Number(process.versions.node.split(".")[0]) >= 22,
    executor: beat
      ? {
          connected: true,
          ready: beat.ready,
          busy: beat.busy,
          reason: beat.reason || "READY",
          managed: beat.managed === true,
          lastContact: new Date(beat.updatedAt).toISOString(),
        }
      : { connected: false, reason: "EXECUTOR_OFFLINE" },
    dependency: await readiness(config),
    autostart,
  };
}
function install(file, sourceRoot = path.resolve(__dirname, "../../..")) {
  const config = configuration(file);
  if (fs.existsSync(path.join(config.hostRoot, "autostart.json")))
    throw Error("AUTOSTART_ALREADY_REGISTERED");
  if (process.platform === "linux" && process.getuid?.() !== 0)
    throw Error("AUTOSTART_SYSTEMD_ROOT_REQUIRED");
  adapter().protect?.(config);
  const target = path.join(config.hostRoot, "executor");
  const runtime = fs.existsSync(target)
    ? verifyBundle(target)
    : bundle(config, sourceRoot);
  const original = readJSON(file);
  if (!fs.existsSync(path.join(config.hostRoot, "host.before-autostart.json")))
    writeJSON(
      path.join(config.hostRoot, "host.before-autostart.json"),
      original,
      true,
    );
  // A fixed local runtime owns dependencies; web requests cannot change this path.
  writeJSON(file, { ...original, runtimeRoot: runtime });
  try {
    const result = adapter().install(config, runtime);
    writeJSON(
      path.join(config.hostRoot, "autostart.json"),
      { format: 1, deploymentId: config.deploymentId, ...result },
      true,
    );
    return {
      installed: true,
      ...result,
      starts: process.platform === "win32" ? "user-logon" : "host-boot",
      runningPanelChanged: false,
    };
  } catch (error) {
    writeJSON(file, original);
    throw error;
  }
}
async function manage(file, operation) {
  const config = configuration(file),
    metadataFile = path.join(config.hostRoot, "autostart.json");
  if (!fs.existsSync(metadataFile)) throw Error("AUTOSTART_NOT_INSTALLED");
  const metadata = readJSON(metadataFile);
  if (metadata.deploymentId !== config.deploymentId)
    throw Error("AUTOSTART_IDENTITY_CHANGED");
  if (
    operation !== "status" &&
    operation !== "start" &&
    (activeHeartbeat(config)?.busy ||
      fs.existsSync(path.join(config.hostRoot, "running.json")))
  )
    throw Error("AUTOSTART_EXECUTOR_BUSY");
  if (operation === "start") require("./shutdown.cjs").clear(config);
  if (["stop", "remove"].includes(operation)) {
    require("./shutdown.cjs").request(config);
    if (activeHeartbeat(config)?.managed) {
      const { listening } = require("./supervise.cjs");
      const deadline = Date.now() + 30000;
      while (await listening(config.controlPort)) {
        if (Date.now() >= deadline) throw Error("AUTOSTART_STOP_PENDING");
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }
  }
  const result = adapter().manage(
    config,
    verifyBundle(path.join(config.hostRoot, "executor")),
    operation,
  );
  if (operation === "remove")
    fs.renameSync(
      safePath(metadataFile),
      path.join(config.hostRoot, "autostart.removed-" + Date.now() + ".json"),
    );
  return result;
}
async function upgrade(file, sourceRoot = path.resolve(__dirname, "../../..")) {
  const config = configuration(file),
    beat = activeHeartbeat(config);
  const { listening } = require("./supervise.cjs");
  if (beat?.busy || fs.existsSync(path.join(config.hostRoot, "running.json")))
    throw Error("AUTOSTART_EXECUTOR_BUSY");
  // An older manual process cannot acknowledge graceful shutdown. Do not kill it.
  if ((await listening(config.controlPort)) && !beat?.managed)
    throw Error("AUTOSTART_MANUAL_EXECUTOR_ACTIVE");
  if (!fs.existsSync(path.join(config.hostRoot, "autostart.json")))
    throw Error("AUTOSTART_NOT_INSTALLED");
  const target = verifyBundle(path.join(config.hostRoot, "executor"));
  const staged = bundle(
    config,
    sourceRoot,
    "executor-next-" + require("node:crypto").randomUUID(),
  );
  verifyBundle(staged);
  await manage(file, "stop");
  if (await listening(config.controlPort))
    throw Error("AUTOSTART_STOP_PENDING");
  const retained = safePath(
    path.join(config.hostRoot, "executor-previous-" + Date.now()),
  );
  // Both resolved targets are fixed children of the protected host directory.
  fs.renameSync(safePath(target), retained);
  try {
    fs.renameSync(safePath(staged), target);
    await manage(file, "start");
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const current = activeHeartbeat(config);
      if (
        current?.managed &&
        current.pid !== beat?.pid &&
        (await listening(config.controlPort))
      )
        return {
          upgraded: true,
          previousRuntime: path.basename(retained),
          runningPanelChanged: false,
        };
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw Error("AUTOSTART_NEW_RUNTIME_NOT_READY");
  } catch (error) {
    // Never swap code underneath a candidate that has already claimed a job.
    await manage(file, "stop");
    if (await listening(config.controlPort))
      throw Error("AUTOSTART_STOP_PENDING");
    if (fs.existsSync(target)) fs.renameSync(safePath(target), staged);
    fs.renameSync(retained, target);
    await manage(file, "start");
    throw error;
  }
}
module.exports = { install, manage, diagnose, upgrade };
