const fs = require("node:fs");
const path = require("node:path");
const { writeJSON, message, seal, safePath } = require("../protocol.cjs");

// Host-only control file: the backend can access the queue, not this directory.
function requested(config) {
  const file = safePath(path.join(config.hostRoot, "executor-stop.json"));
  if (!fs.existsSync(file)) return false;
  const value = message(file, config.key, "executor-stop");
  if (value.deploymentId !== config.deploymentId || value.operation !== "STOP")
    throw Error("AUTOSTART_STOP_INVALID");
  return true;
}
function request(config) {
  writeJSON(
    path.join(config.hostRoot, "executor-stop.json"),
    seal(
      {
        deploymentId: config.deploymentId,
        operation: "STOP",
        createdAt: Date.now(),
      },
      config.key,
      "executor-stop",
    ),
  );
}
function clear(config) {
  if (requested(config))
    fs.unlinkSync(safePath(path.join(config.hostRoot, "executor-stop.json")));
}
module.exports = { requested, request, clear };
