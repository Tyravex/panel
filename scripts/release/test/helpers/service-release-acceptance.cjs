const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { until } = require("./isolated-agent-stack.cjs");

/** Exercise real service jobs, file operations and delegated guards in the disposable Panel/engine. */
async function serviceReleaseAcceptance(stack, nodeId, record) {
  const eggsRoot = path.resolve(
    process.env.TYRAVEX_TEST_EGGS_ROOT || "../tyravex-eggs",
  );
  const repositories = await stack.api("GET", "/egg-repositories");
  const repository =
    repositories.find((item) => item.url.includes("Tyravex/tyravex-eggs")) ||
    (await stack.api("POST", "/egg-repositories", {
      name: "Official acceptance source",
      url: "https://github.com/Tyravex/tyravex-eggs",
    }));
  if (repository.status !== "ENABLED")
    await stack.api("PATCH", `/egg-repositories/${repository.id}/status`, {
      status: "ENABLED",
    });
  const importEgg = (relative) =>
    stack.api(
      "POST",
      `/egg-repositories/${repository.id}/eggs/import?enable=true`,
      JSON.parse(fs.readFileSync(path.join(eggsRoot, relative), "utf8")),
    );
  const owner = await stack.api("GET", "/auth/me");
  console.log(
    "Importing official runtime definitions into the disposable Panel.",
  );
  const nodeEgg = await importEgg(
    "eggs/applications/universal-nodejs/egg.json",
  );
  const minecraftEgg = await importEgg(
    "eggs-v2/games/minecraft-java-vanilla/egg.json",
  );
  assert(nodeEgg.id && minecraftEgg.id);
  const created = [];
  const workspace = (id, operation, args = {}) =>
    stack.api("POST", `/services/${id}/workspace/command`, { operation, args });
  const installed = (id) =>
    until(
      `installation ${id}`,
      async () => {
        const service = await stack.api("GET", `/services/${id}`);
        if (service.installStatus === "FAILED") {
          const history = await stack.api(
            "GET",
            `/services/${id}/jobs/history`,
          );
          fs.writeFileSync(
            path.join(stack.reportDirectory, `service-${id}-failure.json`),
            JSON.stringify(history, null, 2),
          );
          throw Object.assign(
            new Error(
              `Installation failed: ${history[0]?.errorCode || "unknown public code"}`,
            ),
            { terminal: true },
          );
        }
        return service.installStatus === "INSTALLED";
      },
      600000,
    );
  const power = async (id, action) => {
    const job = await stack.api("POST", `/services/${id}/jobs/power`, {
      action,
    });
    return until(
      `${action} ${id}`,
      async () => {
        const current = await stack.api("GET", `/jobs/${job.id}`);
        if (["FAILED", "CANCELLED"].includes(current.status))
          throw Object.assign(
            new Error(
              `${action} failed: ${current.errorCode || current.status}`,
            ),
            { terminal: true },
          );
        if (current.status !== "COMPLETED") return false;
        const metrics = await workspace(id, "runtime.metrics");
        return metrics.running === (action !== "STOP" && action !== "KILL");
      },
      180000,
    );
  };
  const write = async (id, file, content) => {
    let expectedHash = "";
    try {
      expectedHash = (await workspace(id, "files.read", { path: file })).sha256;
    } catch {
      /* The fixture file does not exist on its first write. */
    }
    return workspace(id, "files.write", {
      path: file,
      expectedHash,
      contentBase64: Buffer.from(content).toString("base64"),
    });
  };
  const read = async (id, file) =>
    Buffer.from(
      (await workspace(id, "files.read", { path: file })).contentBase64,
      "base64",
    ).toString();
  async function backupRoundTrip(id, worldFile) {
    const worldHash = worldFile
      ? (await workspace(id, "files.read", { path: worldFile })).sha256
      : undefined;
    await write(id, "/acceptance-marker.txt", "original");
    const { backup } = await workspace(id, "backup.create", {
      backupProvider: "archive",
    });
    assert(backup.id);
    await write(id, "/acceptance-marker.txt", "changed");
    await workspace(id, "backup.restore", { backupId: backup.id });
    assert.equal(await read(id, "/acceptance-marker.txt"), "original");
    if (worldFile)
      assert.equal(
        (await workspace(id, "files.read", { path: worldFile })).sha256,
        worldHash,
      );
    return backup.id;
  }
  const bot = await stack.api("POST", "/admin/services", {
    name: "Acceptance Node application",
    userId: owner.id,
    nodeId,
    categoryKey: "other",
    eggId: nodeEgg.id,
    profileId: "javascript",
    sourceType: "FILES",
    memoryMb: 256,
    cpuPercent: 50,
    diskMb: 256,
  });
  created.push(bot.id);
  console.log(
    "Installing the isolated Node.js application through the real Agent.",
  );
  await stack.api("POST", `/services/${bot.id}/jobs`, { type: "INSTALL" });
  await installed(bot.id);
  await write(
    bot.id,
    "/package.json",
    JSON.stringify({
      name: "acceptance-node-fixture",
      version: "1.0.0",
      private: true,
      scripts: { start: "node index.js" },
    }),
  );
  await write(
    bot.id,
    "/index.js",
    "console.log('acceptance-ready');process.stdin.setEncoding('utf8');process.stdin.on('data',data=>console.log('acceptance-input:'+data.trim()));setInterval(()=>{},1000);\n",
  );
  await power(bot.id, "START");
  await until("application stdout", async () =>
    JSON.stringify(await workspace(bot.id, "runtime.logs")).includes(
      "acceptance-ready",
    ),
  );
  await workspace(bot.id, "runtime.input", { command: "acceptance-ping" });
  await until("application stdin response", async () =>
    JSON.stringify(await workspace(bot.id, "runtime.logs")).includes(
      "acceptance-input:acceptance-ping",
    ),
  );
  await power(bot.id, "RESTART");
  await power(bot.id, "STOP");
  await backupRoundTrip(bot.id);
  await power(bot.id, "START");
  await power(bot.id, "STOP");
  record(
    "Node application installs, starts/stops/restarts, exchanges console input and restores a real backup",
  );

  const address = await stack.api(
    "POST",
    `/admin/nodes/${nodeId}/network/addresses`,
    {
      name: "Isolated loopback",
      host: "127.0.0.1",
      bindIp: "127.0.0.1",
      isEnabled: true,
      isDefault: true,
    },
  );
  await stack.api("POST", `/admin/nodes/${nodeId}/network/pools`, {
    addressId: address.id,
    startPort: 25565,
    endPort: 25565,
    protocol: "tcp",
    label: "Acceptance Minecraft",
    isEnabled: true,
  });
  const minecraft = await stack.api("POST", "/admin/services", {
    name: "Acceptance Minecraft Vanilla",
    userId: owner.id,
    nodeId,
    categoryKey: "server",
    eggId: minecraftEgg.id,
    memoryMb: 1536,
    cpuPercent: 100,
    diskMb: 1024,
  });
  created.push(minecraft.id);
  console.log(
    "Configuring and installing isolated Minecraft 1.21.4 through the real Agent.",
  );
  const configuration = await stack.api(
    "GET",
    `/admin/services/${minecraft.id}/minecraft`,
  );
  assert(
    configuration.versions.some((item) => item.id === "1.21.4"),
    "The official version catalog must contain the selected fixture release",
  );
  await stack.api("PATCH", `/admin/services/${minecraft.id}/minecraft`, {
    expectedUpdatedAt: configuration.expectedUpdatedAt,
    version: "1.21.4",
    hostPort: 25565,
    addressId: address.id,
    eulaAccepted: true,
  });
  await stack.api("POST", `/services/${minecraft.id}/jobs`, {
    type: "INSTALL",
  });
  await installed(minecraft.id);
  const settings = await stack.api(
    "GET",
    `/services/${minecraft.id}/minecraft-tools/config`,
  );
  await stack.api(
    "POST",
    `/services/${minecraft.id}/minecraft-tools/controls.save`,
    { revision: settings.revision, enabled: true },
  );
  await power(minecraft.id, "START");
  await until(
    "Minecraft ready for players",
    async () => {
      const value = await stack.api(
        "GET",
        `/services/${minecraft.id}/minecraft-tools/status`,
      );
      return value.state === "online" && value.online === 0 && value.max === 20;
    },
    240000,
  );
  await workspace(minecraft.id, "runtime.input", {
    command: "say acceptance-minecraft",
  });
  await until("Minecraft command output", async () =>
    JSON.stringify(await workspace(minecraft.id, "runtime.logs")).includes(
      "acceptance-minecraft",
    ),
  );
  await power(minecraft.id, "RESTART");
  await power(minecraft.id, "STOP");
  await backupRoundTrip(minecraft.id, "/world/level.dat");
  await power(minecraft.id, "START");
  await power(minecraft.id, "STOP");
  record(
    "Minecraft 1.21.4 installs through the official Egg, executes a console command and restores a real backup",
  );

  const username = "acceptance-reader",
    password = crypto.randomBytes(24).toString("base64url") + "aA1!";
  const user = await stack.api("POST", "/admin/users", {
    username,
    email: "reader@release.test.invalid",
    password,
  });
  const login = await stack.raw("/auth/login", {
    method: "POST",
    body: JSON.stringify({ usernameOrEmail: username, password }),
  });
  assert.equal(login.status, 201);
  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const reader = async (method, route, body) => {
    const response = await stack.raw(route, {
      method,
      headers: { Cookie: cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return response;
  };
  await stack.api("POST", `/services/${minecraft.id}/members`, {
    userId: user.id,
    permissions: ["service:view"],
  });
  assert.equal((await reader("GET", `/services/${minecraft.id}`)).status, 200);
  for (const [method, suffix, body] of [
    ["GET", "/network"],
    ["GET", "/minecraft-tools/players"],
    ["GET", "/environment"],
    ["POST", "/workspace/command", { operation: "runtime.logs", args: {} }],
    [
      "POST",
      "/workspace/command",
      { operation: "files.list", args: { path: "/" } },
    ],
    ["POST", "/jobs/power", { action: "START" }],
  ]) {
    const denied = await reader(
      method,
      `/services/${minecraft.id}${suffix}`,
      body,
    );
    assert(
      [403, 404].includes(denied.status),
      `View-only member reached ${suffix}: ${denied.status}`,
    );
    await denied.arrayBuffer();
  }
  await stack.api("PATCH", `/services/${minecraft.id}/members/${user.id}`, {
    permissions: ["service:view", "service:files:read"],
  });
  const allowed = await reader(
    "POST",
    `/services/${minecraft.id}/workspace/command`,
    { operation: "files.read", args: { path: "/acceptance-marker.txt" } },
  );
  assert.equal(allowed.status, 201);
  assert.equal(
    Buffer.from((await allowed.json()).contentBase64, "base64").toString(),
    "original",
  );
  const writeDenied = await reader(
    "POST",
    `/services/${minecraft.id}/workspace/command`,
    {
      operation: "files.write",
      args: {
        path: "/forbidden.txt",
        expectedHash: "",
        contentBase64: Buffer.from("denied").toString("base64"),
      },
    },
  );
  assert.equal(writeDenied.status, 403);
  await writeDenied.arrayBuffer();
  await stack.api("DELETE", `/services/${minecraft.id}/members/${user.id}`);
  assert(
    [403, 404].includes(
      (await reader("GET", `/services/${minecraft.id}`)).status,
    ),
  );
  record(
    "real reader account cannot read console/network/environment/players or control power; scoped file read and revocation work",
  );
  return created;
}
module.exports = { serviceReleaseAcceptance };
