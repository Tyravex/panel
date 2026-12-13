const fs = require("node:fs");
const path = require("node:path");
const {
  idPattern,
  versionPattern,
  readJSON,
  safePath,
  keyFromFile,
  message,
} = require("./protocol.cjs");

function configuration(file) {
  file = safePath(file);
  const value = readJSON(file, 16384);
  if (
    value.format !== 1 ||
    !Number.isInteger(value.controlPort) ||
    value.controlPort < 1024 ||
    value.controlPort > 65535 ||
    !idPattern.test(value.deploymentId || "") ||
    !["docker", "native"].includes(value.mode) ||
    !versionPattern.test(value.currentVersion || "") ||
    !/^[a-f0-9]{40,64}$/.test(value.currentCommit || "")
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  const directory = safePath(value.directory),
    hostRoot = path.dirname(file);
  if (
    directory === path.parse(directory).root ||
    !fs.statSync(directory).isDirectory()
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  for (let p = directory; p !== path.dirname(p); p = path.dirname(p))
    if (fs.existsSync(path.join(p, ".git")))
      throw Error("UPDATE_DEVELOPMENT_WORKSPACE_PROTECTED");
  for (const field of [
    "queueDirectory",
    "keyFile",
    "publicKeyFile",
    "runtimeRoot",
  ])
    value[field] = safePath(value[field]);
  if (
    value.queueDirectory === hostRoot ||
    hostRoot.startsWith(value.queueDirectory + path.sep)
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  const publicUrl = new URL(value.publicUrl);
  if (
    publicUrl.username ||
    publicUrl.password ||
    publicUrl.pathname !== "/" ||
    publicUrl.search ||
    publicUrl.hash ||
    (publicUrl.protocol !== "https:" &&
      !(
        publicUrl.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(publicUrl.hostname)
      ))
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  if (
    value.mode === "docker" &&
    (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(value.project || "") ||
      !Array.isArray(value.composeFiles) ||
      !value.composeFiles.length ||
      value.composeFiles.some(
        (name) => !/^compose(?:\.[a-z0-9-]+)?\.yml$/.test(name),
      ))
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  if (
    value.mode === "native" &&
    (!value.packageManager ||
      typeof value.packageManager.file !== "string" ||
      !Array.isArray(value.packageManager.prefix) ||
      value.packageManager.prefix.some((item) => typeof item !== "string"))
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  const key = keyFromFile(value.keyFile);
  const publicKey = fs.readFileSync(safePath(value.publicKeyFile));
  if (
    publicKey.length > 16384 ||
    require("node:crypto").createPublicKey(publicKey).asymmetricKeyType !==
      "ed25519"
  )
    throw Error("UPDATE_SIGNATURE_INVALID");
  return { ...value, directory, hostRoot, key, publicKey };
}
function current(config) {
  const file = path.join(config.hostRoot, "current.json");
  return fs.existsSync(file)
    ? message(file, config.key, "current")
    : {
        version: config.currentVersion,
        commit: config.currentCommit,
        overlay: null,
      };
}
module.exports = { configuration, current };
