const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");

function inspect(config, sourceRoot) {
  if (!config.updaterAutostart) return [];
  let ready = false;
  try {
    const key = fs.readFileSync(config.updaterPublicKeyFile, "utf8");
    if (
      Buffer.byteLength(key) > 4096 ||
      !key.trim().startsWith("-----BEGIN PUBLIC KEY-----") ||
      key.includes("PRIVATE KEY") ||
      crypto.createPublicKey(key).asymmetricKeyType !== "ed25519"
    )
      throw Error();
    createRequire(path.join(sourceRoot, "apps/backend/package.json")).resolve(
      "jszip/dist/jszip.js",
    );
    const identity = fs.readFileSync(
      path.join(
        sourceRoot,
        "apps/backend/src/modules/panel-updates/panel-build.ts",
      ),
      "utf8",
    );
    if (!/channel:\s*['"](?:stable|prerelease)['"]/.test(identity))
      throw Error();
    if (
      !["win32", "linux"].includes(process.platform) ||
      (process.platform === "linux" && process.getuid() !== 0)
    )
      throw Error();
    ready = true;
  } catch {
    /* The public report never includes key bytes or dependency paths. */
  }
  return [
    {
      key: "updater",
      status: ready ? "passed" : "failed",
      code: ready ? "READY" : "AUTOSTART_PREREQUISITES_REQUIRED",
    },
  ];
}
async function apply(config, options) {
  const response = await fetch(new URL("/api/status/build", config.publicUrl), {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  const build = response.ok ? await response.json() : null;
  if (
    !build ||
    build.healthy !== true ||
    !["stable", "prerelease"].includes(build.channel) ||
    !/^[a-f0-9]{40,64}$/.test(build.commit || "") ||
    !require("../../../deployment/updater/protocol.cjs").versionPattern.test(
      build.version || "",
    )
  )
    throw Error("AUTOSTART_TAGGED_DEPLOYMENT_REQUIRED");
  const { enroll } = require("../../../deployment/updater/enrollment.cjs");
  const {
    install,
    manage,
  } = require("../../../deployment/updater/autostart/index.cjs");
  const enrolled = enroll({
    directory: config.directory,
    publicKeyFile: config.updaterPublicKeyFile,
    runtimeRoot: options.sourceRoot,
    currentVersion: build.version,
    currentCommit: build.commit,
    apply: true,
  });
  install(enrolled.configuration, options.sourceRoot);
  if (config.target === "docker")
    await options.run(
      "docker",
      ["compose", "up", "-d", "--no-deps", "backend", "frontend"],
      {
        cwd: config.directory,
        logFile: path.join(config.directory, "installation.log"),
      },
    );
  else {
    const launcher = require("../../../deployment/native/launcher.cjs");
    await launcher.stop(config.directory);
    await launcher.start(config.directory);
  }
  await manage(enrolled.configuration, "start");
}
module.exports = { inspect, apply };
