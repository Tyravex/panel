const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { dockerEnvironment } = require("../docker-environment.cjs");
const sourceRoot = path.resolve(__dirname, "../../..");
function validate(config, options = {}) {
  return require("./configuration.cjs").validateConfiguration(config, {
    sourceRoot: options.sourceRoot || sourceRoot,
  });
}
function environment(config, docker = false) {
  return require("./configuration.cjs").connectionEnvironment(config, {
    docker,
  });
}
async function connections(config, options = {}) {
  if (config.infrastructure === "managed")
    return ["postgres", "redis"].map((key) => ({
      key,
      status: "warning",
      code: "MANAGED_CONNECTIONS_PENDING",
    }));
  const test =
    options.testConnection || require("./connections.cjs").testConnection;
  const results = await Promise.all(
    ["postgres", "redis"].map(async (key) => {
      try {
        const result = await test(config, key);
        return {
          key,
          status: result.ok
            ? "passed"
            : result.code === "DEPENDENCIES_MISSING"
              ? "warning"
              : "failed",
          code: result.code,
        };
      } catch {
        return { key, status: "failed", code: "CONNECTION_CHECK_FAILED" };
      }
    }),
  );
  return results;
}
function safeEnvironment(extra = {}) {
  const allowed = new Set([
    "PATH",
    "SYSTEMROOT",
    "WINDIR",
    "COMSPEC",
    "PATHEXT",
    "PROGRAMFILES",
    "PROGRAMFILES(X86)",
    "PROGRAMW6432",
    "PROGRAMDATA",
    "ALLUSERSPROFILE",
    "TEMP",
    "TMP",
    "TMPDIR",
    "HOME",
    "USERPROFILE",
    "HOMEDRIVE",
    "HOMEPATH",
    "APPDATA",
    "LOCALAPPDATA",
    "PNPM_HOME",
    "USERNAME",
    "USER",
    "LOGNAME",
    "SHELL",
    "TERM",
    "CI",
    "NO_COLOR",
    "FORCE_COLOR",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "NO_PROXY",
    "SSL_CERT_FILE",
    "SSL_CERT_DIR",
    "NODE_EXTRA_CA_CERTS",
  ]);
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) =>
        allowed.has(key.toUpperCase()) || /^(?:LANG$|LC_|COREPACK_)/i.test(key),
    ),
  );
  return { ...inherited, ...extra };
}
function run(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    const docker =
      file === "docker"
        ? Object.fromEntries(
            Object.entries(process.env).filter(([key]) =>
              /^DOCKER_/i.test(key),
            ),
          )
        : {};
    const child = spawn(file, args, {
      cwd: options.cwd,
      env: safeEnvironment({ ...docker, ...options.env }),
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    // Build/setup output can contain the installation code. Keep it in the private deployment log.
    const log = options.logFile
      ? fs.createWriteStream(options.logFile, { flags: "a", mode: 0o600 })
      : null;
    child.stdout.on("data", (chunk) => log?.write(chunk));
    child.stderr.on("data", (chunk) => log?.write(chunk));
    let done = false;
    const finish = (error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      log?.end();
      error ? reject(new Error("INSTALLATION_COMMAND_FAILED")) : resolve();
    };
    const timer = setTimeout(
      () => {
        child.kill();
        finish(new Error("timeout"));
      },
      options.timeout || 20 * 60000,
    );
    timer.unref();
    log?.on("error", () => {
      if (!done && child.exitCode === null) child.kill();
      finish(new Error("log"));
    });
    child.once("error", finish);
    child.once("close", (code) =>
      finish(code === 0 ? null : new Error("failed")),
    );
  });
}
async function inspectConfiguration(input, options = {}) {
  const config = validate(input, options);
  const adapter =
    config.target === "native"
      ? require("./native-deployment.cjs")
      : require("./docker-deployment.cjs");
  const checks = [
    ...(await adapter.inspect(config, options)),
    ...(await connections(config, options)),
    ...require("./updater-autostart.cjs").inspect(
      config,
      options.sourceRoot || sourceRoot,
    ),
  ];
  const { postgres, redis, ...summary } = config;
  if (postgres)
    summary.postgres = {
      host: postgres.host,
      port: postgres.port,
      database: postgres.database,
      username: postgres.username,
      tls: postgres.tls,
    };
  if (redis)
    summary.redis = {
      host: redis.host,
      port: redis.port,
      database: redis.database,
      username: redis.username,
      tls: redis.tls,
    };
  return {
    summary,
    checks,
    ready: checks.every((check) => check.status !== "failed"),
    actions: [
      ...adapter.actions(config),
      ...(config.updaterAutostart ? ["REGISTER_UPDATER_AUTOSTART"] : []),
    ],
  };
}
async function applyInstallation(input, options = {}) {
  if (options.allowMigrations !== true)
    throw new Error("EXPLICIT_MIGRATION_CONFIRMATION_REQUIRED");
  const config = validate(input, options);
  const phase = (value) => options.onPhase?.(value);
  phase("CHECKING");
  const report = await inspectConfiguration(config, options);
  if (!report.ready) throw new Error("INSTALLATION_PREFLIGHT_FAILED");
  const adapter =
    config.target === "native"
      ? require("./native-deployment.cjs")
      : require("./docker-deployment.cjs");
  await adapter.apply(config, {
    ...options,
    phase,
    run: options.run || run,
    sourceRoot: options.sourceRoot || sourceRoot,
  });
  if (config.updaterAutostart) {
    phase("CONFIGURING_UPDATER");
    await require("./updater-autostart.cjs").apply(config, {
      ...options,
      run: options.run || run,
      sourceRoot: options.sourceRoot || sourceRoot,
    });
  }
  phase("READY");
  return {
    url: config.publicUrl,
    directory: config.directory,
    target: config.target,
  };
}
module.exports = {
  inspectConfiguration,
  applyInstallation,
  environment,
  connections,
  safeEnvironment,
  run,
  sourceRoot,
};
