const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const idPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const versionPattern =
  /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-(beta|rc)\.(0|[1-9]\d{0,8}))?$/;
const operations = ["PLAN", "DOWNLOAD", "INSTALL"];
const phases = [
  "QUEUED",
  "VERIFYING",
  "DOWNLOADING",
  "PREPARING",
  "PLANNED",
  "DOWNLOADED",
  "BACKUP",
  "STOPPING",
  "MIGRATING",
  "STARTING",
  "HEALTHCHECK",
  "SUCCEEDED",
  "FAILED",
  "ROLLED_BACK",
  "RECOVERY_REQUIRED",
  "ROLLING_BACK",
];
function safePath(value) {
  if (typeof value !== "string" || !path.isAbsolute(value))
    throw Error("UPDATER_ABSOLUTE_PATH_REQUIRED");
  const resolved = path.resolve(value);
  for (let p = resolved; p !== path.dirname(p); p = path.dirname(p))
    if (fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink())
      throw Error("UPDATER_LINK_REJECTED");
  return resolved;
}
function readJSON(file, maximum = 262144) {
  file = safePath(file);
  const fd = fs.openSync(
    file,
    fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0),
  );
  try {
    const info = fs.fstatSync(fd);
    if (!info.isFile() || info.size > maximum)
      throw Error("UPDATER_INVALID_FILE");
    return JSON.parse(fs.readFileSync(fd, "utf8"));
  } finally {
    fs.closeSync(fd);
  }
}
function keyFromFile(file) {
  const target = safePath(file),
    stat = fs.lstatSync(target);
  if (
    !stat.isFile() ||
    stat.size > 256 ||
    (process.platform !== "win32" && stat.mode & 0o077)
  )
    throw Error("UPDATER_KEY_NOT_PRIVATE");
  const key = fs.readFileSync(target, "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(key)) throw Error("UPDATER_KEY_INVALID");
  return key;
}
function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonical(value[key]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
function seal(data, key, purpose) {
  const encoded = canonical(data);
  if (Buffer.byteLength(encoded) > 250000)
    throw Error("UPDATER_MESSAGE_TOO_LARGE");
  return {
    data,
    mac: crypto
      .createHmac("sha256", Buffer.from(key, "hex"))
      .update(`tyravex-update-v1:${purpose}:` + encoded)
      .digest("hex"),
  };
}
function unseal(envelope, key, purpose) {
  if (!envelope || !/^[a-f0-9]{64}$/.test(envelope.mac || ""))
    throw Error("UPDATER_MESSAGE_INVALID");
  const expected = seal(envelope.data, key, purpose).mac;
  if (
    !crypto.timingSafeEqual(
      Buffer.from(envelope.mac, "hex"),
      Buffer.from(expected, "hex"),
    )
  )
    throw Error("UPDATER_MESSAGE_INVALID");
  return envelope.data;
}
function writeJSON(file, data, exclusive = false) {
  file = safePath(file);
  const bytes = JSON.stringify(data);
  if (Buffer.byteLength(bytes) > 262144)
    throw Error("UPDATER_MESSAGE_TOO_LARGE");
  if (exclusive) {
    fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    return;
  }
  if (fs.existsSync(file) && !fs.lstatSync(file).isFile())
    throw Error("UPDATER_INVALID_FILE");
  const temporary = file + "." + crypto.randomUUID() + ".tmp";
  fs.writeFileSync(temporary, bytes, { flag: "wx", mode: 0o600 });
  fs.renameSync(temporary, file);
}
function message(file, key, purpose) {
  return unseal(readJSON(file), key, purpose);
}
function validateRequest(value, deploymentId, now = Date.now()) {
  if (
    !value ||
    value.format !== 1 ||
    value.deploymentId !== deploymentId ||
    !idPattern.test(value.id || "") ||
    !operations.includes(value.operation) ||
    !versionPattern.test(value.version || "") ||
    !Number.isSafeInteger(value.createdAt) ||
    value.createdAt > now + 30000 ||
    now - value.createdAt > 600000
  )
    throw Error("UPDATER_REQUEST_INVALID");
  if (
    value.operation === "INSTALL" &&
    (!idPattern.test(value.planId || "") ||
      !/^[a-f0-9]{64}$/.test(value.planHash || ""))
  )
    throw Error("UPDATER_PLAN_REQUIRED");
  return value;
}
function inWindow(policy, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: policy.timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (name) => parts.find((item) => item.type === name)?.value;
  let day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    part("weekday"),
  );
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  const minutes = (value) =>
    Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const start = minutes(policy.windowStart),
    end = minutes(policy.windowEnd);
  if (start > end && minute < end) day = (day + 6) % 7;
  return (
    policy.updateDays.includes(day) &&
    (start < end
      ? minute >= start && minute < end
      : minute >= start || minute < end)
  );
}
module.exports = {
  idPattern,
  versionPattern,
  operations,
  phases,
  safePath,
  readJSON,
  keyFromFile,
  canonical,
  seal,
  unseal,
  writeJSON,
  message,
  validateRequest,
  inWindow,
};
