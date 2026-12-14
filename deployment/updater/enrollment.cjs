const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const {
  safePath,
  writeJSON,
  readJSON,
  versionPattern,
} = require("./protocol.cjs");
const {
  privateEnvironment,
} = require("../../scripts/installation/protected-files.cjs");

/** Host enrollment is an explicit operator command, never an HTTP operation. */
function enroll({
  directory,
  publicKeyFile,
  runtimeRoot,
  currentVersion,
  currentCommit,
  controlPort = 18182,
  apply = false,
}) {
  directory = safePath(directory);
  publicKeyFile = safePath(publicKeyFile);
  runtimeRoot = safePath(runtimeRoot);
  if (
    !versionPattern.test(currentVersion || "") ||
    !/^[a-f0-9]{40,64}$/.test(currentCommit || "") ||
    !Number.isInteger(controlPort) ||
    controlPort < 1024 ||
    controlPort > 65535
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  for (let p = directory; p !== path.dirname(p); p = path.dirname(p))
    if (fs.existsSync(path.join(p, ".git")))
      throw Error("UPDATE_DEVELOPMENT_WORKSPACE_PROTECTED");
  const keyBytes = fs.readFileSync(publicKeyFile, "utf8");
  if (
    Buffer.byteLength(keyBytes) > 4096 ||
    !keyBytes.trim().startsWith("-----BEGIN PUBLIC KEY-----") ||
    keyBytes.includes("PRIVATE KEY") ||
    crypto.createPublicKey(keyBytes).asymmetricKeyType !== "ed25519"
  )
    throw Error("UPDATE_SIGNATURE_INVALID");
  createRequire(path.join(runtimeRoot, "apps/backend/package.json")).resolve(
    "jszip",
  );
  const native = fs.existsSync(path.join(directory, "native.json"));
  const hostRoot = path.join(directory, ".panel-updater");
  if (fs.existsSync(hostRoot)) throw Error("UPDATER_ALREADY_ENROLLED");
  const source = native
    ? readJSON(path.join(directory, "native.json"))
    : privateEnvironment(path.join(directory, ".env"), [
        "COMPOSE_PROJECT_NAME",
        "COMPOSE_FILE",
        "PANEL_PUBLIC_URL",
      ]);
  const publicUrl = native ? source.publicUrl : source.PANEL_PUBLIC_URL;
  const url = new URL(publicUrl);
  if (
    url.pathname !== "/" ||
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  const composeFiles = native
    ? undefined
    : source.COMPOSE_FILE?.split(path.delimiter);
  if (
    !native &&
    (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(source.COMPOSE_PROJECT_NAME || "") ||
      !composeFiles?.length ||
      composeFiles.some(
        (name) => !/^compose(?:\.[a-z0-9-]+)?\.yml$/.test(name),
      ))
  )
    throw Error("UPDATER_CONFIGURATION_INVALID");
  if (
    !native &&
    process.platform !== "win32" &&
    ![0, 1000].includes(process.getuid())
  )
    throw Error("UPDATER_QUEUE_PERMISSIONS_REQUIRED");
  const deploymentId = crypto.randomUUID(),
    key = crypto.randomBytes(32).toString("hex");
  fs.mkdirSync(hostRoot, { mode: 0o700 });
  const queueDirectory = path.join(hostRoot, "queue"),
    keyFile = path.join(hostRoot, "bridge.key"),
    publicKey = path.join(hostRoot, "release-public.pem");
  fs.mkdirSync(queueDirectory, { mode: 0o700 });
  if (!native && process.platform !== "win32" && process.getuid() === 0)
    fs.chownSync(queueDirectory, 1000, 1000);
  fs.writeFileSync(keyFile, key + "\n", { flag: "wx", mode: 0o600 });
  fs.copyFileSync(publicKeyFile, publicKey, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(publicKey, 0o600);
  const value = {
    format: 1,
    deploymentId,
    mode: native ? "native" : "docker",
    directory,
    queueDirectory,
    keyFile,
    publicKeyFile: publicKey,
    runtimeRoot,
    currentVersion,
    currentCommit,
    controlPort,
    publicUrl,
    ...(native
      ? {
          packageManager:
            require("../../scripts/installation/configurator/native-deployment.cjs").packageManager(),
        }
      : { project: source.COMPOSE_PROJECT_NAME, composeFiles }),
  };
  writeJSON(path.join(hostRoot, "host.json"), value, true);
  if (native) {
    const file = path.join(directory, "environment.json"),
      env = readJSON(file);
    fs.copyFileSync(
      file,
      path.join(hostRoot, "original-environment.json"),
      fs.constants.COPYFILE_EXCL,
    );
    const next = {
      ...env,
      PANEL_UPDATER_DIRECTORY: queueDirectory,
      PANEL_UPDATER_KEY_FILE: keyFile,
      PANEL_UPDATER_DEPLOYMENT_ID: deploymentId,
    };
    if (apply) writeJSON(file, next);
    else
      writeJSON(path.join(hostRoot, "environment.proposed.json"), next, true);
  } else {
    const overlay = {
      services: {
        backend: {
          environment: {
            PANEL_UPDATER_DIRECTORY: "/panel-update-queue",
            PANEL_UPDATER_KEY: key,
            PANEL_UPDATER_DEPLOYMENT_ID: deploymentId,
          },
          volumes: [
            {
              type: "bind",
              source: queueDirectory
                .replaceAll("\\", "/")
                .replaceAll("$", "$$"),
              target: "/panel-update-queue",
            },
          ],
        },
      },
    };
    writeJSON(path.join(directory, "compose.updater.yml"), overlay, true);
    const file = path.join(directory, ".env"),
      bytes = fs.readFileSync(file);
    fs.writeFileSync(path.join(hostRoot, "original.env"), bytes, {
      flag: "wx",
      mode: 0o600,
    });
    const next = bytes
      .toString("utf8")
      .replace(
        /^COMPOSE_FILE=.*$/m,
        `COMPOSE_FILE='${[...composeFiles, "compose.updater.yml"].join(path.delimiter)}'`,
      );
    if (next === bytes.toString("utf8"))
      throw Error("UPDATER_COMPOSE_CONFIGURATION_INVALID");
    if (apply) fs.writeFileSync(file, next, { mode: 0o600 });
    else
      fs.writeFileSync(path.join(hostRoot, "environment.proposed.env"), next, {
        flag: "wx",
        mode: 0o600,
      });
    value.composeFiles.push("compose.updater.yml");
    writeJSON(path.join(hostRoot, "host.json"), value);
  }
  return {
    configuration: path.join(hostRoot, "host.json"),
    deploymentId,
    applied: apply,
    requiresPanelRestart: true,
  };
}
module.exports = { enroll };
