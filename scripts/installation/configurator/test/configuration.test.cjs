const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  validateConfiguration,
  connectionEnvironment,
} = require("../configuration.cjs");

function fixture(t) {
  const root = fs.realpathSync(
    fs.mkdtempSync(
      path.join(os.tmpdir(), "tyravex-configurator-configuration-"),
    ),
  );
  const sourceRoot = path.join(root, "source");
  fs.mkdirSync(sourceRoot);
  t.after(() => {
    const resolved = path.resolve(root);
    assert.equal(path.dirname(resolved), fs.realpathSync(os.tmpdir()));
    assert.ok(
      path.basename(resolved).startsWith("tyravex-configurator-configuration-"),
    );
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  const config = {
    target: "docker",
    mode: "basic",
    directory: path.join(root, "deployment"),
    publicUrl: "http://localhost:8080/",
    proxy: "automatic",
    httpPort: 8080,
    backendPort: 3000,
    infrastructure: "managed",
  };
  return {
    root,
    sourceRoot,
    config,
    validate: (input) => validateConfiguration(input, { sourceRoot }),
  };
}
function external(config) {
  return {
    ...config,
    target: "native",
    infrastructure: "external",
    postgres: {
      host: "127.0.0.1",
      port: 5432,
      database: "panel",
      username: "owner",
      password: "fixture-only",
      tls: false,
    },
    redis: {
      host: "localhost",
      port: 6379,
      database: 0,
      username: "",
      password: "",
      tls: false,
    },
  };
}
function rejects(code, work) {
  assert.throws(work, (error) => error.code === code && error.message === code);
}

test("normalization is readonly and drops hidden managed connection fields", (t) => {
  const f = fixture(t);
  const normalized = f.validate({
    ...f.config,
    dataDirectory: "",
    postgres: { unexpected: "hidden-secret" },
    redis: "ignored",
  });
  assert.equal(normalized.publicUrl, "http://localhost:8080");
  assert.equal(normalized.directory, f.config.directory);
  assert.equal("postgres" in normalized, false);
  assert.equal("redis" in normalized, false);
  assert.equal("dataDirectory" in normalized, false);
  assert.deepEqual(connectionEnvironment(normalized), {});
  assert.equal(fs.existsSync(normalized.directory), false);
  assert.deepEqual(fs.readdirSync(f.root), ["source"]);
});

test("autostart is explicit, reviewed in the plan and requires an existing local key path", (t) => {
  const f = fixture(t),
    key = path.join(f.root, "release-public.pem");
  fs.writeFileSync(key, "public key fixture");
  assert.equal("updaterAutostart" in f.validate(f.config), false);
  const result = f.validate({
    ...f.config,
    updaterAutostart: true,
    updaterPublicKeyFile: key,
  });
  assert.equal(result.updaterAutostart, true);
  assert.equal(result.updaterPublicKeyFile, key);
  rejects("CONFIGURATION_INVALID_UPDATER", () =>
    f.validate({ ...f.config, updaterAutostart: "true" }),
  );
  rejects("CONFIGURATION_INVALID_UPDATER", () =>
    f.validate({ ...f.config, updaterPublicKeyFile: key }),
  );
  rejects("CONFIGURATION_INVALID_UPDATER", () =>
    f.validate({
      ...f.config,
      updaterAutostart: true,
      updaterPublicKeyFile: path.join(f.root, "missing.pem"),
    }),
  );
});

test("native external configuration supports fresh custom data and preserves literal credentials", (t) => {
  const f = fixture(t);
  const input = external(f.config);
  input.dataDirectory = path.join(input.directory, "data", "persistent");
  const normalized = f.validate(input);
  assert.equal(normalized.dataDirectory, input.dataDirectory);
  assert.equal(normalized.postgres.password, input.postgres.password);
  assert.equal(fs.existsSync(input.directory), false);
  assert.equal(fs.existsSync(input.dataDirectory), false);
  rejects("CONFIGURATION_NATIVE_EXTERNAL_REQUIRED", () =>
    f.validate({ ...f.config, target: "native" }),
  );
});

test("fresh custom data also works for Docker without overwriting existing data", (t) => {
  const f = fixture(t);
  const data = path.join(f.root, "new-data");
  assert.equal(
    f.validate({ ...f.config, dataDirectory: data }).dataDirectory,
    data,
  );
  fs.mkdirSync(data);
  fs.writeFileSync(path.join(data, "keep.txt"), "retained fixture");
  rejects("CONFIGURATION_FRESH_DIRECTORY_REQUIRED", () =>
    f.validate({ ...f.config, dataDirectory: data }),
  );
  assert.equal(
    fs.readFileSync(path.join(data, "keep.txt"), "utf8"),
    "retained fixture",
  );
});

test("rejects source overlap, existing deployment roots and missing external parents", (t) => {
  const f = fixture(t);
  rejects("CONFIGURATION_OUTSIDE_SOURCE_REQUIRED", () =>
    f.validate({ ...f.config, directory: path.join(f.sourceRoot, "deploy") }),
  );
  rejects("CONFIGURATION_OUTSIDE_SOURCE_REQUIRED", () =>
    f.validate({ ...f.config, dataDirectory: path.join(f.sourceRoot, "data") }),
  );
  rejects("CONFIGURATION_OUTSIDE_SOURCE_REQUIRED", () =>
    f.validate({
      ...f.config,
      directory: path.join(
        path.resolve(__dirname, "../../../.."),
        "configurator-forbidden-deploy",
      ),
    }),
  );
  rejects("CONFIGURATION_PARENT_REQUIRED", () =>
    f.validate({
      ...f.config,
      directory: path.join(f.root, "missing-parent", "deploy"),
    }),
  );
  rejects("CONFIGURATION_PARENT_REQUIRED", () =>
    f.validate({
      ...f.config,
      dataDirectory: path.join(f.root, "missing-parent", "data"),
    }),
  );
  fs.mkdirSync(f.config.directory);
  rejects("CONFIGURATION_FRESH_DIRECTORY_REQUIRED", () => f.validate(f.config));
});

test("rejects control characters, filesystem roots, and Windows device/UNC aliases", (t) => {
  const f = fixture(t);
  rejects("CONFIGURATION_ABSOLUTE_PATH_REQUIRED", () =>
    f.validate({ ...f.config, directory: path.join(f.root, "new\tdirectory") }),
  );
  rejects("CONFIGURATION_FRESH_DIRECTORY_REQUIRED", () =>
    f.validate({ ...f.config, directory: path.parse(f.root).root }),
  );
  if (process.platform === "win32")
    for (const directory of [
      "\\\\server\\share\\deployment",
      "\\\\?\\C:\\deployment",
      path.join(f.root, "CON"),
      path.join(f.root, "new."),
      path.join(f.root, "invalid*name"),
    ])
      rejects("CONFIGURATION_LOCAL_PATH_REQUIRED", () =>
        f.validate({ ...f.config, directory }),
      );
});

test("data cannot overlap installer runtime, control, configuration or gateway paths", (t) => {
  const f = fixture(t);
  for (const relative of [
    "",
    "runtime",
    "runtime/nested",
    "logs",
    ".native-control.json",
    "setup-token",
    "Caddyfile",
    "compose.production.yml",
    "environment.json",
    "sensitive",
  ]) {
    rejects("CONFIGURATION_DATA_PATH_CONFLICT", () =>
      f.validate({
        ...f.config,
        dataDirectory: path.join(f.config.directory, relative),
      }),
    );
  }
  rejects("CONFIGURATION_DATA_PATH_CONFLICT", () =>
    f.validate({
      ...f.config,
      dataDirectory: path.join(f.root, "data,extra-mount-option"),
    }),
  );
  assert.equal(
    f.validate({
      ...external(f.config),
      dataDirectory: path.join(f.root, "native-data,comma"),
    }).dataDirectory,
    path.join(f.root, "native-data,comma"),
  );
});

test("rejects symlink and junction ancestors, including a dangling target", (t) => {
  const f = fixture(t);
  const real = path.join(f.root, "real");
  fs.mkdirSync(real);
  const alias = path.join(f.root, "alias");
  try {
    fs.symlinkSync(
      real,
      alias,
      process.platform === "win32" ? "junction" : "dir",
    );
  } catch (error) {
    if (["EPERM", "EACCES", "ENOSYS"].includes(error.code)) {
      t.skip("Host does not allow fixture symlinks");
      return;
    }
    throw error;
  }
  rejects("CONFIGURATION_SYMLINK_PATH", () =>
    f.validate({ ...f.config, directory: path.join(alias, "deploy") }),
  );
  rejects("CONFIGURATION_SYMLINK_PATH", () =>
    f.validate({ ...f.config, dataDirectory: path.join(alias, "data") }),
  );
  fs.rmdirSync(real);
  rejects("CONFIGURATION_SYMLINK_PATH", () =>
    f.validate({ ...f.config, directory: path.join(alias, "deploy") }),
  );
});

test("requires strict plain JSON and refuses arbitrary source, image, environment or shell fields", (t) => {
  const f = fixture(t);
  for (const key of [
    "source",
    "image",
    "backendImage",
    "env",
    "command",
    "trusted",
  ])
    rejects("CONFIGURATION_UNKNOWN_FIELD", () =>
      f.validate({ ...f.config, [key]: "not accepted" }),
    );
  const getter = { ...f.config };
  Object.defineProperty(getter, "postgres", {
    enumerable: true,
    get() {
      throw new Error("Getter must not run");
    },
  });
  rejects("CONFIGURATION_INVALID_JSON", () => f.validate(getter));
  rejects("CONFIGURATION_INVALID_JSON", () =>
    f.validate({ ...f.config, postgres: new Date() }),
  );
  rejects("CONFIGURATION_UNKNOWN_FIELD", () =>
    f.validate({
      ...external(f.config),
      postgres: { ...external(f.config).postgres, options: "-c malicious" },
    }),
  );
});

test("allows HTTP only on loopback with the selected port and HTTPS only on a public domain", (t) => {
  const f = fixture(t);
  assert.equal(
    f.validate({ ...f.config, publicUrl: "https://panel.example.test/" })
      .publicUrl,
    "https://panel.example.test",
  );
  assert.equal(
    f.validate({ ...f.config, publicUrl: "http://[::1]:8080/" }).publicUrl,
    "http://[::1]:8080",
  );
  for (const url of [
    "http://panel.example.test:8080",
    "http://0.0.0.0:8080",
    "https://localhost",
    "https://192.0.2.1",
    "https://panel.example.test:8443",
    "https://user:pass@panel.example.test",
    "https://panel.example.test/path",
    "https://panel.example.test/?url=x",
    "https://panel.example.test/#fragment",
    "http://localhost:8081",
  ])
    rejects("CONFIGURATION_INVALID_PUBLIC_URL", () =>
      f.validate({ ...f.config, publicUrl: url }),
    );
});

test("validates numeric ports, native private port conflicts, external TLS flags and Redis database bounds", (t) => {
  const f = fixture(t);
  for (const value of [0, 65536, 1.5, "5432"])
    rejects("CONFIGURATION_INVALID_PORT", () =>
      f.validate({ ...f.config, backendPort: value }),
    );
  rejects("CONFIGURATION_PORT_CONFLICT", () =>
    f.validate({ ...external(f.config), backendPort: 8080 }),
  );
  rejects("CONFIGURATION_INVALID_CONNECTION", () =>
    f.validate({
      ...external(f.config),
      postgres: { ...external(f.config).postgres, tls: "false" },
    }),
  );
  for (const database of [-1, 16, "0", 0.5])
    rejects("CONFIGURATION_INVALID_CONNECTION", () =>
      f.validate({
        ...external(f.config),
        redis: { ...external(f.config).redis, database },
      }),
    );
});

test("environment URLs percent-encode every credential delimiter and require verified PostgreSQL TLS", (t) => {
  const f = fixture(t);
  const input = external(f.config);
  input.postgres = {
    ...input.postgres,
    host: "DB.Example.test",
    database: "panel/database name",
    username: "owner/@%!",
    password: "p@ss/?&=$!()'*+%#\n",
    tls: true,
  };
  input.redis = {
    ...input.redis,
    username: "cache/user:admin",
    password: "redis@/?!()'*%\n",
    tls: true,
    database: 15,
  };
  const config = f.validate(input);
  const env = connectionEnvironment(config);
  const pg = new URL(env.DATABASE_URL);
  const redis = new URL(env.REDIS_URL);
  assert.equal(decodeURIComponent(pg.username), input.postgres.username);
  assert.equal(decodeURIComponent(pg.password), input.postgres.password);
  assert.equal(
    decodeURIComponent(pg.pathname.slice(1)),
    input.postgres.database,
  );
  assert.equal(pg.searchParams.get("sslmode"), "verify-full");
  assert.equal(redis.protocol, "rediss:");
  assert.equal(decodeURIComponent(redis.password), input.redis.password);
  assert.equal(redis.pathname, "/15");
  assert.equal(/[\r\n!'()*]/.test(env.DATABASE_URL), false);
  assert.equal(/[\r\n!'()*]/.test(env.REDIS_URL), false);
});

test("Docker remapping is explicit and recognizes canonical IPv6 and mapped loopback", (t) => {
  const f = fixture(t);
  for (const hostname of [
    "127.0.0.1",
    "localhost",
    "[::1]",
    "0:0:0:0:0:0:0:1",
    "::ffff:127.0.0.1",
  ]) {
    const input = external(f.config);
    input.postgres.host = hostname;
    input.redis.host = hostname;
    const config = f.validate(input);
    const host = connectionEnvironment(config);
    const docker = connectionEnvironment(config, { docker: true });
    assert.notEqual(
      new URL(host.DATABASE_URL).hostname,
      "host.docker.internal",
    );
    assert.equal(new URL(docker.DATABASE_URL).hostname, "host.docker.internal");
    assert.equal(new URL(docker.REDIS_URL).hostname, "host.docker.internal");
  }
  const input = external(f.config);
  input.postgres.host = "database.example.test";
  assert.equal(
    new URL(
      connectionEnvironment(f.validate(input), { docker: true }).DATABASE_URL,
    ).hostname,
    "database.example.test",
  );
  for (const host of [
    "postgres://server",
    "server/path",
    "127.1",
    "0x7f000001",
    "db?options=unsafe",
  ])
    rejects("CONFIGURATION_INVALID_CONNECTION", () =>
      f.validate({ ...input, postgres: { ...input.postgres, host } }),
    );
});
