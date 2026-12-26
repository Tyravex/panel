const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const protocol = require("./protocol.cjs");
const { current } = require("./configuration.cjs");
const { download, hash } = require("./download.cjs");
const { pendingMigrations, newer } = require("./release-manifest.cjs");
const { prepareUpdate } = require("../../scripts/release/prepare-update.cjs");
const { run, health } = require("./commands.cjs");
const { assertPluginCompatibility } = require("./plugin-compatibility.cjs");
const terminal = new Set([
  "PLANNED",
  "DOWNLOADED",
  "SUCCEEDED",
  "FAILED",
  "ROLLED_BACK",
  "RECOVERY_REQUIRED",
]);
function hostFile(config, name) {
  return protocol.safePath(path.join(config.hostRoot, name));
}
function sharedWrite(config, name, value) {
  const file = path.join(config.queueDirectory, name);
  protocol.writeJSON(file, value);
  // Docker's backend runs as UID 1000. A root host executor must publish
  // private queue receipts for that same identity, not root-only mode 0600.
  if (
    config.mode === "docker" &&
    process.platform !== "win32" &&
    process.getuid() === 0
  )
    fs.chownSync(file, 1000, 1000);
}
function snapshot(config) {
  const files =
    config.mode === "native"
      ? ["native.json", "environment.json"]
      : [".env", ...config.composeFiles];
  return Object.fromEntries(
    files.map((name) => [
      name,
      hash(
        fs.readFileSync(protocol.safePath(path.join(config.directory, name))),
      ),
    ]),
  );
}
function heartbeat(config, busy = false) {
  const recovery = fs.existsSync(hostFile(config, "recovery-required.json"));
  sharedWrite(
    config,
    "heartbeat.json",
    protocol.seal(
      {
        format: 1,
        deploymentId: config.deploymentId,
        updatedAt: Date.now(),
        ready: !recovery && !config.runtimeStatus?.reason,
        busy,
        mode: config.mode,
        currentVersion: current(config).version,
        reason: recovery
          ? "UPDATE_RECOVERY_REQUIRED"
          : (config.runtimeStatus?.reason ?? null),
        managed: config.runtimeStatus?.managed === true,
        pid: process.pid,
        ...(config.runtimeStatus?.retryAt
          ? { retryAt: config.runtimeStatus.retryAt }
          : {}),
      },
      config.key,
      "heartbeat",
    ),
  );
}
function writeState(config, request, phase, extra = {}) {
  sharedWrite(
    config,
    request.id + ".state.json",
    protocol.seal(
      require("./telemetry.cjs").state(config, request, phase, extra),
      config.key,
      "state",
    ),
  );
}
function archiveRequest(config, name) {
  const directory = hostFile(config, "requests");
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  fs.renameSync(
    path.join(config.queueDirectory, name),
    path.join(directory, `${crypto.randomUUID()}-${name}`),
  );
}
function planResult(value) {
  const {
    archiveDirectory,
    releaseDirectory,
    configurationHash,
    pluginSnapshotHash,
    ...publicPlan
  } = value;
  return publicPlan;
}
async function execute(config, request, options = {}) {
  const phase = (value, details = {}) => {
    writeState(config, request, value, details);
    heartbeat(config, true);
  };
  if (fs.existsSync(hostFile(config, "recovery-required.json")))
    throw Error("UPDATE_RECOVERY_REQUIRED");
  const previous = current(config);
  if (!newer(request.version, previous.version))
    throw Error("UPDATE_DOWNGRADE_BLOCKED");
  const logFile = hostFile(config, "operations.log");
  const command = options.run || run,
    check = options.health || health;
  const adapter = options.adapter || require(`./adapters/${config.mode}.cjs`);
  if (request.operation !== "INSTALL") {
    const archive = await (options.download || download)(
      config,
      request.version,
      phase,
      options,
    );
    if (request.operation === "DOWNLOAD")
      return {
        phase: "DOWNLOADED",
        result: {
          version: archive.manifest.version,
          sha256: archive.manifest.sha256,
        },
      };
    phase("PREPARING");
    const manifest = archive.manifest;
    if (Number(process.versions.node.split(".")[0]) < manifest.nodeMajor)
      throw Error("UPDATE_NODE_VERSION_REQUIRED");
    const pending = pendingMigrations(request.snapshot?.migrations, manifest);
    const pluginSnapshotHash = await assertPluginCompatibility(
      config,
      archive,
      request.snapshot,
    );
    const value = {
      id: request.id,
      version: manifest.version,
      commit: manifest.commit,
      sha256: manifest.sha256,
      pendingMigrations: pending,
      rollbackCompatible: manifest.rollbackCompatible,
      previousVersion: previous.version,
      previousCommit: previous.commit,
      expiresAt: Date.now() + 600000,
      archiveDirectory: archive.target,
      configurationHash: snapshot(config),
      pluginSnapshotHash,
    };
    const planHash = hash(Buffer.from(protocol.canonical(value)));
    const record = { ...value, planHash };
    const plans = hostFile(config, "plans");
    fs.mkdirSync(plans, { recursive: true, mode: 0o700 });
    protocol.writeJSON(
      path.join(plans, request.id + ".json"),
      protocol.seal(record, config.key, "plan"),
      true,
    );
    return { phase: "PLANNED", result: planResult(record) };
  }
  const plan = protocol.message(
    hostFile(config, `plans/${request.planId}.json`),
    config.key,
    "plan",
  );
  if (
    plan.planHash !== request.planHash ||
    plan.version !== request.version ||
    plan.expiresAt < Date.now() ||
    plan.previousVersion !== previous.version ||
    plan.previousCommit !== previous.commit ||
    protocol.canonical(plan.configurationHash) !==
      protocol.canonical(snapshot(config))
  )
    throw Error("UPDATE_PLAN_EXPIRED");
  if (
    !request.backup ||
    request.backup.verified !== true ||
    !protocol.idPattern.test(request.backup.id || "") ||
    !/^[a-f0-9]{64}$/.test(request.backup.sha256 || "")
  )
    throw Error("UPDATE_VERIFIED_BACKUP_REQUIRED");
  if (plan.pendingMigrations.length && request.approveMigrations !== true)
    throw Error("UPDATE_MIGRATION_APPROVAL_REQUIRED");
  if (
    (plan.version.includes("-") || plan.pendingMigrations.length) &&
    request.automatic === true
  )
    throw Error("UPDATE_MANUAL_APPROVAL_REQUIRED");
  const manifestFile = path.join(plan.archiveDirectory, "panel-manifest.json");
  const { verifyManifest } = require("./release-manifest.cjs");
  const manifest = verifyManifest(
    fs.readFileSync(manifestFile),
    fs.readFileSync(path.join(plan.archiveDirectory, "panel-manifest.sig")),
    config.publicKey,
  );
  if (manifest.sha256 !== plan.sha256 || manifest.commit !== plan.commit)
    throw Error("UPDATE_PLAN_CHANGED");
  if (
    protocol.canonical(
      pendingMigrations(request.snapshot?.migrations, manifest),
    ) !== protocol.canonical(plan.pendingMigrations) ||
    (plan.pluginSnapshotHash &&
      plan.pluginSnapshotHash !==
        (await assertPluginCompatibility(
          config,
          { manifest, target: plan.archiveDirectory },
          request.snapshot,
        )))
  )
    throw Error("UPDATE_PLAN_CHANGED");
  // Recheck even legacy plans, which predate installed-plugin snapshot binding.
  if (!plan.pluginSnapshotHash)
    await assertPluginCompatibility(
      config,
      { manifest, target: plan.archiveDirectory },
      request.snapshot,
    );
  phase("VERIFYING", {
    previousVersion: previous.version,
    pendingMigrations: plan.pendingMigrations.length,
    completedStages: ["download", "backup"],
  });
  const releases = protocol.safePath(path.join(config.directory, "releases"));
  fs.mkdirSync(releases, { recursive: true, mode: 0o700 });
  const release = path.join(releases, request.id);
  phase("PREPARING");
  await (options.prepareUpdate || prepareUpdate)({
    manifestPath: manifestFile,
    signaturePath: path.join(plan.archiveDirectory, "panel-manifest.sig"),
    publicKeyPath: config.publicKeyFile,
    artifactPath: path.join(plan.archiveDirectory, "panel-update.zip"),
    destination: release,
    dependencyRoot: config.runtimeRoot,
  });
  phase("PREPARING", {
    completedStages: ["download", "verify", "backup"],
    previousVersion: previous.version,
  });
  // Verified code contains no operator secrets. Images run as an unprivileged user.
  const codePermissions = (directory) => {
    for (const name of fs.readdirSync(directory)) {
      const file = protocol.safePath(path.join(directory, name)),
        info = fs.lstatSync(file);
      if (info.isSymbolicLink()) throw Error("UPDATE_UNSAFE_PATH");
      if (info.isDirectory()) {
        fs.chmodSync(file, 0o755);
        codePermissions(file);
      } else if (info.isFile()) fs.chmodSync(file, 0o644);
      else throw Error("UPDATE_UNSAFE_PATH");
    }
  };
  codePermissions(release);
  const prepared = await adapter.prepare(
    config,
    release,
    manifest,
    command,
    logFile,
  );
  // Enrollment identity must still describe the live deployment before stopping it.
  await check(config, previous.version, previous.commit, options);
  const configurationBackup = hostFile(config, `configuration-${request.id}`);
  fs.mkdirSync(configurationBackup, { mode: 0o700 });
  for (const name of Object.keys(plan.configurationHash)) {
    const target = path.join(configurationBackup, name);
    fs.copyFileSync(
      protocol.safePath(path.join(config.directory, name)),
      target,
      fs.constants.COPYFILE_EXCL,
    );
    fs.chmodSync(target, 0o600);
  }
  let stopping = false,
    migrated = false,
    migrationCompleted = false;
  try {
    phase("STOPPING", { completedStages: ["install"] });
    stopping = true;
    await adapter.stop(config, previous, command, logFile);
    if (plan.pendingMigrations.length) {
      phase("MIGRATING");
      migrated = true;
      await adapter.migrate(config, prepared, command, logFile);
      migrationCompleted = true;
    }
    phase("STARTING", {
      completedStages: ["migrate"],
      pendingMigrations: plan.pendingMigrations.length,
    });
    await adapter.start(config, prepared, command, logFile);
    phase("HEALTHCHECK", { completedStages: ["restart"] });
    await check(config, plan.version, plan.commit, options);
    phase("HEALTHCHECK", { completedStages: ["health"] });
    protocol.writeJSON(
      hostFile(config, "current.json"),
      protocol.seal(
        { version: plan.version, commit: plan.commit, ...prepared },
        config.key,
        "current",
      ),
    );
    return {
      phase: "SUCCEEDED",
      result: {
        version: plan.version,
        commit: plan.commit,
        backup: request.backup,
        migrations: plan.pendingMigrations.length,
        healthVerified: true,
        healthVerifiedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    if (
      stopping &&
      error.message !== "UPDATE_COMMAND_TIMEOUT" &&
      (!migrated || (migrationCompleted && plan.rollbackCompatible))
    ) {
      try {
        phase("ROLLING_BACK");
        await adapter.stop(config, prepared, command, logFile);
        await adapter.start(config, previous, command, logFile);
        await check(config, previous.version, previous.commit, options);
        return {
          phase: "ROLLED_BACK",
          error: "UPDATE_HEALTH_FAILED",
          result: { version: previous.version, backup: request.backup },
        };
      } catch {
        /* An uncertain rollback must remain blocked for operator recovery. */
      }
    }
    protocol.writeJSON(
      hostFile(config, "recovery-required.json"),
      protocol.seal(
        { id: request.id, version: plan.version, createdAt: Date.now() },
        config.key,
        "recovery",
      ),
    );
    return {
      phase: "RECOVERY_REQUIRED",
      error: "UPDATE_RECOVERY_REQUIRED",
      result: { backup: request.backup },
    };
  }
}
async function tick(config, options = {}) {
  heartbeat(config);
  const lock = hostFile(config, "running.json");
  if (fs.existsSync(lock)) {
    const previous = protocol.readJSON(lock);
    if (previous.operation === "INSTALL") {
      protocol.writeJSON(
        hostFile(config, "recovery-required.json"),
        protocol.seal(
          { id: previous.id, createdAt: Date.now() },
          config.key,
          "recovery",
        ),
      );
      writeState(config, previous, "RECOVERY_REQUIRED", {
        error: "UPDATE_RECOVERY_REQUIRED",
      });
    } else
      writeState(config, previous, "FAILED", { error: "UPDATE_INTERRUPTED" });
    fs.renameSync(
      lock,
      hostFile(config, `interrupted-${crypto.randomUUID()}.json`),
    );
    heartbeat(config);
    return;
  }
  const files = fs
    .readdirSync(config.queueDirectory)
    .filter((name) => /^[a-f0-9-]{36}\.request\.json$/.test(name))
    .sort()
    .slice(0, 100);
  for (const name of files) {
    let request;
    try {
      request = protocol.message(
        path.join(config.queueDirectory, name),
        config.key,
        "request",
      );
      if (name !== request.id + ".request.json")
        throw Error("UPDATER_REQUEST_INVALID");
      protocol.validateRequest(request, config.deploymentId);
    } catch {
      // Quarantine malformed/expired messages; old files must not starve newer work.
      // A structurally valid but expired signed request gets a terminal receipt.
      try {
        if (name !== request?.id + ".request.json")
          throw Error("UPDATER_REQUEST_INVALID");
        protocol.validateRequest(
          { ...request, createdAt: Date.now() },
          config.deploymentId,
        );
        writeState(config, request, "FAILED", {
          error: "UPDATE_REQUEST_EXPIRED",
        });
      } catch {
        /* No state is attributed to unauthenticated or malformed input. */
      }
      archiveRequest(config, name);
      continue;
    }
    const state = path.join(config.queueDirectory, request.id + ".state.json");
    if (fs.existsSync(state)) {
      const value = protocol.message(state, config.key, "state");
      if (terminal.has(value.phase)) {
        if (value.phase !== "RECOVERY_REQUIRED") archiveRequest(config, name);
        continue;
      }
    }
    protocol.writeJSON(
      lock,
      {
        id: request.id,
        version: request.version,
        operation: request.operation,
      },
      true,
    );
    try {
      const result = await execute(config, request, options);
      writeState(config, request, result.phase, {
        result: result.result,
        error: result.error || null,
      });
    } catch (error) {
      writeState(config, request, "FAILED", {
        error: /^[A-Z][A-Z0-9_]{1,99}$/.test(error.message)
          ? error.message
          : "UPDATE_FAILED",
        ...(error.pluginConflicts?.length
          ? { result: { pluginConflicts: error.pluginConflicts } }
          : {}),
      });
    } finally {
      fs.unlinkSync(lock);
      heartbeat(config);
    }
    return;
  }
}
module.exports = { execute, tick, heartbeat, snapshot, writeState };
