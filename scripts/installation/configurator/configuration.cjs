const fs = require("node:fs");
const path = require("node:path");
const { isIP } = require("node:net");
const { domainToASCII } = require("node:url");
const DEFAULT_SOURCE_ROOT = path.resolve(__dirname, "../../..");

const ROOT_KEYS = [
  "target",
  "mode",
  "directory",
  "dataDirectory",
  "publicUrl",
  "proxy",
  "httpPort",
  "backendPort",
  "infrastructure",
  "postgres",
  "redis",
  "updaterAutostart",
  "updaterPublicKeyFile",
];
const POSTGRES_KEYS = [
  "host",
  "port",
  "database",
  "username",
  "password",
  "tls",
];
const REDIS_KEYS = ["host", "port", "database", "username", "password", "tls"];
const RESERVED_PATHS = [
  "runtime",
  "gateway",
  "control",
  "logs",
  "sensitive",
  "secrets",
  "certificates",
  "caddy",
  "nginx",
  ".env",
  ".env.runtime",
  "configurator",
  "config",
  ".native-control.json",
  "native.json",
  "environment.json",
  "setup-token",
  "start.cjs",
  "stop.cjs",
  "installation.log",
  "Caddyfile",
  "installation-owned.json",
  "compose.yml",
  "compose.yaml",
  "compose.override.yml",
  "compose.override.yaml",
  "INSTALLATION.txt",
  ".installation-data-marker.json",
];

function fail(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}
function plain(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}
function json(value, depth = 0, seen = new Set()) {
  if (depth > 20) fail("CONFIGURATION_INVALID_JSON");
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if ((!Array.isArray(value) && !plain(value)) || seen.has(value))
    fail("CONFIGURATION_INVALID_JSON");
  seen.add(value);
  if (Reflect.ownKeys(value).some((key) => typeof key !== "string"))
    fail("CONFIGURATION_INVALID_JSON");
  for (const [key, descriptor] of Object.entries(
    Object.getOwnPropertyDescriptors(value),
  )) {
    if (Array.isArray(value) && key === "length") continue;
    if (!descriptor.enumerable || !("value" in descriptor))
      fail("CONFIGURATION_INVALID_JSON");
    json(descriptor.value, depth + 1, seen);
  }
  seen.delete(value);
}
function keys(value, allowed) {
  if (!plain(value) || Object.keys(value).some((key) => !allowed.includes(key)))
    fail("CONFIGURATION_UNKNOWN_FIELD");
}
function choice(value, values, code) {
  if (!values.includes(value)) fail(code);
  return value;
}
function port(value) {
  if (!Number.isInteger(value) || value < 1 || value > 65535)
    fail("CONFIGURATION_INVALID_PORT");
  return value;
}
function text(value, maximum, empty = false) {
  if (
    typeof value !== "string" ||
    value.length > maximum ||
    (!empty && !value.length) ||
    value.includes("\0")
  )
    fail("CONFIGURATION_INVALID_CONNECTION");
  try {
    encodeURIComponent(value);
  } catch {
    fail("CONFIGURATION_INVALID_CONNECTION");
  }
  return value;
}
function host(value) {
  let hostname = text(value, 253);
  if (hostname !== hostname.trim() || /[\s/@?#\\%]/.test(hostname))
    fail("CONFIGURATION_INVALID_CONNECTION");
  if (hostname.startsWith("[") && hostname.endsWith("]"))
    hostname = hostname.slice(1, -1);
  if (isIP(hostname) === 6)
    return new URL(`http://[${hostname}]`).hostname.slice(1, -1);
  if (isIP(hostname) === 4) return hostname;
  if (/^(?:0x[a-f0-9]+|[0-9]+)(?:\.(?:0x[a-f0-9]+|[0-9]+))*$/i.test(hostname))
    fail("CONFIGURATION_INVALID_CONNECTION");
  hostname = domainToASCII(hostname).toLowerCase().replace(/\.$/, "");
  if (
    !hostname ||
    hostname.length > 253 ||
    !hostname
      .split(".")
      .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  )
    fail("CONFIGURATION_INVALID_CONNECTION");
  return hostname;
}
function connection(value, kind) {
  keys(value, kind === "postgres" ? POSTGRES_KEYS : REDIS_KEYS);
  if (typeof value.tls !== "boolean") fail("CONFIGURATION_INVALID_CONNECTION");
  const result = {
    host: host(value.host),
    port: port(value.port),
    database: value.database,
    username: text(value.username, 128, kind === "redis"),
    password: text(value.password, 1024, true),
    tls: value.tls,
  };
  if (kind === "postgres") {
    result.database = text(value.database, 128);
    if (!value.username.length) fail("CONFIGURATION_INVALID_CONNECTION");
  } else if (
    !Number.isInteger(value.database) ||
    value.database < 0 ||
    value.database > 15
  )
    fail("CONFIGURATION_INVALID_CONNECTION");
  return result;
}
function inside(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}
function stat(value) {
  try {
    return fs.lstatSync(value);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    fail("CONFIGURATION_PATH_UNAVAILABLE");
  }
}
function absolute(value) {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 2048 ||
    value !== value.trim() ||
    /[\x00-\x1f\x7f]/.test(value) ||
    !path.isAbsolute(value)
  )
    fail("CONFIGURATION_ABSOLUTE_PATH_REQUIRED");
  try {
    encodeURIComponent(value);
  } catch {
    fail("CONFIGURATION_ABSOLUTE_PATH_REQUIRED");
  }
  if (
    process.platform === "win32" &&
    (/^[\\/]{2}/.test(value) ||
      value
        .split(/[\\/]/)
        .slice(1)
        .some(
          (part) =>
            /[ .]$/.test(part) ||
            /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part) ||
            /[:<>"|?*]/.test(part),
        ))
  )
    fail("CONFIGURATION_LOCAL_PATH_REQUIRED");
  const resolved = path.resolve(value);
  if (resolved === path.parse(resolved).root)
    fail("CONFIGURATION_FRESH_DIRECTORY_REQUIRED");
  return resolved;
}
function ancestors(value) {
  for (let current = value; ; current = path.dirname(current)) {
    const info = stat(current);
    if (info?.isSymbolicLink()) fail("CONFIGURATION_SYMLINK_PATH");
    if (info && !info.isDirectory()) fail("CONFIGURATION_DIRECTORY_REQUIRED");
    if (current === path.dirname(current)) break;
  }
}
function fresh(value, sources, freshRoot) {
  const resolved = absolute(value);
  ancestors(resolved);
  if (stat(resolved)) fail("CONFIGURATION_FRESH_DIRECTORY_REQUIRED");
  let parent = path.dirname(resolved);
  const immediateParentExists = !!stat(parent);
  while (!stat(parent)) parent = path.dirname(parent);
  if (!stat(parent)?.isDirectory()) fail("CONFIGURATION_PARENT_REQUIRED");
  let canonical;
  try {
    canonical = path.resolve(
      fs.realpathSync(parent),
      path.relative(parent, resolved),
    );
  } catch {
    fail("CONFIGURATION_PATH_UNAVAILABLE");
  }
  // Canonical existing parents also close Windows short-name aliases into the checkout.
  if (
    sources.some(
      (source) => inside(source, canonical) || inside(canonical, source),
    )
  )
    fail("CONFIGURATION_OUTSIDE_SOURCE_REQUIRED");
  if (!immediateParentExists && (!freshRoot || !inside(freshRoot, canonical)))
    fail("CONFIGURATION_PARENT_REQUIRED");
  try {
    fs.accessSync(parent, fs.constants.W_OK | fs.constants.X_OK);
  } catch {
    fail("CONFIGURATION_PARENT_NOT_WRITABLE");
  }
  return canonical;
}
function loopback(value) {
  let normalized = value.replace(/^\[|\]$/g, "").toLowerCase();
  if (isIP(normalized) === 6)
    normalized = new URL(`http://[${normalized}]`).hostname.slice(1, -1);
  return (
    normalized === "localhost" ||
    normalized === "::1" ||
    (isIP(normalized) === 4 && normalized.split(".")[0] === "127") ||
    /^::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}$/.test(normalized)
  );
}
function publicUrl(value, httpPort) {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    value !== value.trim() ||
    /[\s\\]/.test(value)
  )
    fail("CONFIGURATION_INVALID_PUBLIC_URL");
  let url;
  try {
    url = new URL(value);
  } catch {
    fail("CONFIGURATION_INVALID_PUBLIC_URL");
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    !["http:", "https:"].includes(url.protocol)
  )
    fail("CONFIGURATION_INVALID_PUBLIC_URL");
  if (url.protocol === "http:") {
    if (!loopback(url.hostname) || Number(url.port || 80) !== httpPort)
      fail("CONFIGURATION_INVALID_PUBLIC_URL");
  } else if (
    loopback(url.hostname) ||
    url.port ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
      url.hostname,
    )
  )
    fail("CONFIGURATION_INVALID_PUBLIC_URL");
  return url.origin;
}

/** Reads metadata only. Creating directories and applying infrastructure is an explicit later step. */
function validateConfiguration(
  input,
  { sourceRoot = DEFAULT_SOURCE_ROOT } = {},
) {
  json(input);
  keys(input, ROOT_KEYS);
  const target = choice(
    input.target,
    ["docker", "native"],
    "CONFIGURATION_INVALID_TARGET",
  );
  const infrastructure = choice(
    input.infrastructure,
    ["managed", "external"],
    "CONFIGURATION_INVALID_INFRASTRUCTURE",
  );
  if (target === "native" && infrastructure !== "external")
    fail("CONFIGURATION_NATIVE_EXTERNAL_REQUIRED");
  const mode = choice(
    input.mode,
    ["basic", "advanced"],
    "CONFIGURATION_INVALID_MODE",
  );
  const proxy = choice(
    input.proxy,
    ["automatic", "external"],
    "CONFIGURATION_INVALID_PROXY",
  );
  const httpPort = port(input.httpPort);
  const backendPort = port(input.backendPort);
  if (target === "native" && httpPort === backendPort)
    fail("CONFIGURATION_PORT_CONFLICT");
  let sources;
  try {
    sources = [
      ...new Set([
        path.resolve(sourceRoot),
        fs.realpathSync(sourceRoot),
        DEFAULT_SOURCE_ROOT,
        fs.realpathSync(DEFAULT_SOURCE_ROOT),
      ]),
    ];
  } catch {
    fail("CONFIGURATION_SOURCE_UNAVAILABLE");
  }
  const directory = fresh(input.directory, sources);
  const normalized = {
    target,
    mode,
    directory,
    publicUrl: publicUrl(input.publicUrl, httpPort),
    proxy,
    httpPort,
    backendPort,
    infrastructure,
  };
  if (
    input.updaterAutostart !== undefined &&
    typeof input.updaterAutostart !== "boolean"
  )
    fail("CONFIGURATION_INVALID_UPDATER");
  if (input.updaterAutostart) {
    const file = absolute(input.updaterPublicKeyFile);
    ancestors(path.dirname(file));
    if (
      !stat(file)?.isFile() ||
      stat(file).isSymbolicLink() ||
      stat(file).size > 4096
    )
      fail("CONFIGURATION_INVALID_UPDATER");
    normalized.updaterAutostart = true;
    normalized.updaterPublicKeyFile = file;
  } else if (input.updaterPublicKeyFile) fail("CONFIGURATION_INVALID_UPDATER");
  if (input.dataDirectory !== undefined && input.dataDirectory !== "") {
    const dataDirectory = fresh(input.dataDirectory, sources, directory);
    if (target === "docker" && dataDirectory.includes(","))
      fail("CONFIGURATION_DATA_PATH_CONFLICT");
    const firstPart = path
      .relative(directory, dataDirectory)
      .split(path.sep)[0];
    if (
      inside(dataDirectory, directory) ||
      (inside(directory, dataDirectory) &&
        /^compose.*\.ya?ml$/i.test(firstPart)) ||
      RESERVED_PATHS.some((name) => {
        const reserved = path.join(directory, name);
        return (
          inside(reserved, dataDirectory) || inside(dataDirectory, reserved)
        );
      })
    )
      fail("CONFIGURATION_DATA_PATH_CONFLICT");
    normalized.dataDirectory = dataDirectory;
  }
  if (infrastructure === "external") {
    normalized.postgres = connection(input.postgres, "postgres");
    normalized.redis = connection(input.redis, "redis");
  }
  return normalized;
}

function encode(value) {
  return encodeURIComponent(String(value)).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
function urlHost(hostname, docker) {
  const actual =
    docker && loopback(hostname) ? "host.docker.internal" : hostname;
  return isIP(actual) === 6 ? `[${actual}]` : actual;
}
/** Only adapters receive these secrets. The host test keeps original endpoints; Docker remapping is explicit. */
function connectionEnvironment(config, { docker = false } = {}) {
  if (!plain(config) || typeof docker !== "boolean")
    fail("CONFIGURATION_INVALID_CONNECTION");
  if (config.infrastructure === "managed" && config.target === "docker")
    return {};
  if (config.infrastructure !== "external")
    fail("CONFIGURATION_INVALID_INFRASTRUCTURE");
  const postgres = connection(config.postgres, "postgres");
  const redis = connection(config.redis, "redis");
  const redisAuth =
    redis.username || redis.password
      ? `${encode(redis.username)}:${encode(redis.password)}@`
      : "";
  return {
    DATABASE_URL: `postgresql://${encode(postgres.username)}:${encode(postgres.password)}@${urlHost(postgres.host, docker)}:${postgres.port}/${encode(postgres.database)}?sslmode=${postgres.tls ? "verify-full" : "disable"}`,
    REDIS_URL: `${redis.tls ? "rediss" : "redis"}://${redisAuth}${urlHost(redis.host, docker)}:${redis.port}/${redis.database}`,
  };
}

module.exports = { validateConfiguration, connectionEnvironment };
