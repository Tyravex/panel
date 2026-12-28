const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { createRequire } = require("node:module");
const { plan, prepare } = require("../../../installation/install.cjs");
const {
  dockerEnvironment,
} = require("../../../installation/docker-environment.cjs");
const {
  verifyManifest,
} = require("../../../../deployment/updater/release-manifest.cjs");
const sourceRoot = path.resolve(__dirname, "../../../..");
const JSZip = createRequire(path.join(sourceRoot, "apps/backend/package.json"))(
  "jszip",
);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(label, action, timeout = 120000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      const result = await action();
      if (result) return result;
    } catch (error) {
      if (error.terminal) throw error;
      last = error;
    }
    await pause(500);
  }
  throw new Error(`${label} timed out${last ? ` (${last.message})` : ""}`);
}

/** Create fresh deployment credentials and an independent Docker engine, never mount the host socket. */
async function isolatedAgentStack(packageDirectory, trustedFingerprint) {
  if (process.env.TYRAVEX_TEST_AGENT_UPDATE_ACTIVE !== "1")
    throw Error("Explicit isolated test opt-in required");
  const manifestBytes = fs.readFileSync(
    path.join(packageDirectory, "panel-manifest.json"),
  );
  const publicKey = fs.readFileSync(
    path.join(packageDirectory, "panel-release-public.pem"),
  );
  const fingerprint = crypto
    .createHash("sha256")
    .update(
      crypto.createPublicKey(publicKey).export({ type: "spki", format: "der" }),
    )
    .digest("hex");
  assert.equal(
    fingerprint,
    trustedFingerprint,
    "Use an independently trusted release key fingerprint",
  );
  const manifest = verifyManifest(
    manifestBytes,
    fs.readFileSync(path.join(packageDirectory, "panel-manifest.sig")),
    publicKey,
  );
  const zipBytes = fs.readFileSync(
    path.join(packageDirectory, "panel-update.zip"),
  );
  assert.equal(zipBytes.length, manifest.bytes);
  assert.equal(
    crypto.createHash("sha256").update(zipBytes).digest("hex"),
    manifest.sha256,
  );
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "tyravex-agent-release-smoke-"),
  );
  const project = `tyravex-agent-test-${crypto.randomBytes(6).toString("hex")}`;
  const reportDirectory = path.join(sourceRoot, "local-data", project);
  fs.mkdirSync(reportDirectory, { mode: 0o700 });
  const context = path.join(root, "source");
  const deployment = path.join(root, "deployment");
  const backendImage = `${project}-backend:verified`;
  const frontendImage = `${project}-frontend:verified`;
  const sourceOverlay = [];
  fs.writeFileSync(
    path.join(reportDirectory, "fixture.json"),
    JSON.stringify(
      { root, project, deployment, backendImage, frontendImage },
      null,
      2,
    ),
  );
  let url,
    cookie = "";
  const password = crypto.randomBytes(24).toString("base64url") + "aA1!";
  const run = (binary, args, options = {}) => {
    const result = spawnSync(binary, args, {
      encoding: "utf8",
      windowsHide: true,
      timeout: 600000,
      maxBuffer: 16 * 1024 * 1024,
      env: dockerEnvironment(),
      ...options,
    });
    if (options.log)
      fs.appendFileSync(
        path.join(reportDirectory, options.log),
        (result.stdout || "") + (result.stderr || ""),
      );
    if (result.error || result.status !== 0) {
      const diagnostic = ((result.stderr || "") + (result.error?.message || ""))
        .slice(-4096)
        .replaceAll(password, "[redacted]")
        .replace(/[a-f0-9]{64}/g, "[redacted]")
        .replace(
          /-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/g,
          "[redacted PEM]",
        );
      fs.appendFileSync(
        path.join(reportDirectory, "command-failures.log"),
        `${binary} ${args[0]}: ${diagnostic}\n`,
      );
      throw Error(
        `Owned test command failed: ${binary} ${args[0]} (exit ${result.status})`,
      );
    }
    return result.stdout.trim();
  };
  const docker = (args) => run("docker", args);
  const compose = (args) =>
    run(
      "docker",
      [
        "compose",
        "-p",
        project,
        "-f",
        "compose.yml",
        "-f",
        "compose.managed.yml",
        "-f",
        "test-engine.json",
        ...args,
      ],
      { cwd: deployment },
    );
  const id = () => compose(["ps", "-q", "test-engine"]).trim();
  const engine = (args) => docker(["exec", id(), ...args]);
  const raw = (route, init = {}) =>
    fetch(`${url}/api${route}`, {
      ...init,
      signal: AbortSignal.timeout(20000),
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
        ...init.headers,
      },
    });
  const api = async (method, route, body, expected, headers = {}) => {
    const response = await raw(route, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (expected !== undefined)
      assert.equal(response.status, expected, `${method} ${route}`);
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const code =
        typeof payload.message === "string" &&
        /^[A-Z_]{1,100}$/.test(payload.message)
          ? payload.message
          : "request rejected";
      throw Error(`${method} ${route}: ${response.status} ${code}`);
    }
    return response.json();
  };
  async function cleanup() {
    assert.match(project, /^tyravex-agent-test-[a-f0-9]{12}$/);
    assert.equal(path.dirname(root), os.tmpdir());
    assert.match(path.basename(root), /^tyravex-agent-release-smoke-/);
    if (fs.existsSync(path.join(deployment, "test-engine.json"))) {
      const containers = compose(["ps", "-a", "-q"])
        .split(/\s+/)
        .filter(Boolean);
      for (const container of containers)
        assert.equal(
          docker([
            "inspect",
            "--format",
            '{{index .Config.Labels "com.docker.compose.project"}}',
            container,
          ]),
          project,
        );
      compose(["down", "--volumes", "--remove-orphans"]);
    }
    for (const image of [backendImage, frontendImage]) {
      spawnSync("docker", ["image", "rm", image], {
        windowsHide: true,
        stdio: "ignore",
      });
    }
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
  try {
    fs.mkdirSync(context);
    const zip = await JSZip.loadAsync(zipBytes, { checkCRC32: true });
    for (const [name, entry] of Object.entries(zip.files)) {
      if (entry.dir) continue;
      const target = path.resolve(context, name);
      if (!target.startsWith(context + path.sep) || name.includes("\\"))
        throw Error("Unsafe release archive path");
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, await entry.async("nodebuffer"));
    }
    const identity = JSON.parse(
      fs.readFileSync(path.join(context, "release.json"), "utf8"),
    );
    assert.equal(identity.commit, manifest.commit);
    assert.equal(identity.version, manifest.version);
    // Explicit, narrowly scoped candidate mode. Never describe these images as an
    // unchanged signed release: preserve hashes of every overlaid source file.
    if (process.env.TYRAVEX_TEST_LOCAL_OWNERSHIP_FIX === "1") {
      for (const relative of [
        "apps/backend/src/modules/nodes/transport/ownership/ownership-snapshot-sender.ts",
        "apps/backend/src/modules/nodes/transport/websocket/agent-websocket.server.ts",
      ]) {
        const bytes = fs.readFileSync(path.join(sourceRoot, relative));
        fs.writeFileSync(path.join(context, relative), bytes);
        sourceOverlay.push({
          path: relative,
          sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
        });
      }
      fs.writeFileSync(
        path.join(reportDirectory, "local-source-overlay.json"),
        JSON.stringify(sourceOverlay, null, 2),
      );
      console.log(
        "LOCAL CANDIDATE: the verified release base has the explicitly recorded ownership-dispatch fix.",
      );
    }
    console.log(
      `Building isolated images from verified Panel ${manifest.version} (${manifest.commit.slice(0, 7)}).`,
    );
    run(
      "docker",
      [
        "build",
        "-t",
        backendImage,
        "-f",
        "deployment/docker/backend.Dockerfile",
        ".",
      ],
      { cwd: context, log: "backend-build.log" },
    );
    run(
      "docker",
      [
        "build",
        "-t",
        frontendImage,
        "-f",
        "deployment/docker/frontend.Dockerfile",
        ".",
      ],
      { cwd: context, log: "frontend-build.log" },
    );
    const port = await new Promise((resolve) => {
      const socket = net.createServer();
      socket.listen(0, "127.0.0.1", () => {
        const value = socket.address().port;
        socket.close(() => resolve(value));
      });
    });
    url = `http://127.0.0.1:${port}`;
    const options = {
      "--directory": deployment,
      "--url": url,
      "--source": context,
      "--backend-image": backendImage,
      "--frontend-image": frontendImage,
    };
    prepare(options, plan(options));
    // Sharing only the disposable backend's network namespace permits loopback HTTP.
    // The nested daemon owns its filesystem, containers and socket, with no host bind mounts.
    fs.writeFileSync(
      path.join(deployment, "test-engine.json"),
      JSON.stringify({
        services: {
          backend: {
            environment: {
              SERVICE_AGENT_COMMANDS_ENABLED: "true",
              TRUSTED_PROXY_IPS: "127.0.0.1",
            },
          },
          "test-engine": {
            image: "docker:29.2.1-dind",
            privileged: true,
            network_mode: "service:backend",
            entrypoint: ["dockerd-entrypoint.sh"],
            command: ["dockerd", "--host=unix:///var/run/docker.sock"],
            volumes: ["test-engine-data:/var/lib/docker"],
            depends_on: { backend: { condition: "service_healthy" } },
          },
        },
        volumes: { "test-engine-data": {} },
      }),
    );
    compose(["up", "-d", "--wait", "postgres", "redis"]);
    compose(["up", "-d", "--wait", "--wait-timeout", "90"]);
    await until("nested Docker", () => {
      try {
        return engine(["docker", "info", "--format", "{{.ServerVersion}}"]);
      } catch {
        return false;
      }
    });
    const setupToken = fs
      .readFileSync(path.join(deployment, "setup-token"), "utf8")
      .trim();
    await api(
      "POST",
      "/setup/complete",
      {
        owner: {
          username: "release-owner",
          email: "owner@release.test.invalid",
          password,
        },
        panelName: "Isolated release acceptance",
        language: "en",
        timeZone: "UTC",
        defaultRole: "User",
        registrationEnabled: false,
      },
      201,
      { "X-Tyravex-Setup-Token": setupToken },
    );
    await until("normal application", async () => {
      const response = await raw("/setup/status");
      const value = await response.json();
      return response.ok && value.ready && !value.required;
    });
    const login = await raw("/auth/login", {
      method: "POST",
      body: JSON.stringify({ usernameOrEmail: "release-owner", password }),
    });
    assert.equal(login.status, 201);
    cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const me = await api("GET", "/auth/me");
    assert(me.roles.includes("Owner"));
  } catch (error) {
    await cleanup();
    throw error;
  }
  return {
    root,
    project,
    reportDirectory,
    context,
    deployment,
    manifest,
    sourceOverlay,
    password,
    compose,
    docker,
    engine,
    id,
    raw,
    api,
    cleanup,
    setCookie(value) {
      cookie = value;
    },
    get ownerHeaders() {
      return { Cookie: cookie };
    },
    get url() {
      return url;
    },
    until,
    run,
  };
}
module.exports = { isolatedAgentStack, until, pause };
