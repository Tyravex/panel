const fs = require("node:fs");
const path = require("node:path");
const { safePath } = require("../protocol.cjs");

// Supervisor logs accept fixed event identifiers, never child output or credentials.
function logEvent(config, event, { limit = 1024 * 1024, retain = 3 } = {}) {
  if (!/^[A-Z][A-Z0-9_]{1,79}$/.test(event))
    throw Error("AUTOSTART_LOG_EVENT_INVALID");
  const file = safePath(path.join(config.hostRoot, "executor.log"));
  if (fs.existsSync(file) && fs.statSync(file).size >= limit) {
    for (let index = retain; index >= 1; index--) {
      const target = safePath(file + "." + index);
      if (fs.existsSync(target)) fs.unlinkSync(target);
      const source = index === 1 ? file : safePath(file + "." + (index - 1));
      if (fs.existsSync(source)) fs.renameSync(source, target);
    }
  }
  fs.appendFileSync(
    file,
    JSON.stringify({ at: new Date().toISOString(), event }) + "\n",
    { mode: 0o600 },
  );
}
module.exports = { logEvent };
