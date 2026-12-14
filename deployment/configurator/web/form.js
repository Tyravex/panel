const integer = (value, minimum, maximum) => {
  const parsed = Number(value);
  return (
    String(value).trim() !== "" &&
    Number.isInteger(parsed) &&
    parsed >= minimum &&
    parsed <= maximum
  );
};
const absolutePath = (value) =>
  /^\//.test(value) || /^[a-z]:[\\/]/i.test(value);
const host = (value) =>
  value.length > 0 && value.length <= 253 && !/\s|:\/\//.test(value);
const value = (form, name) => form.elements.namedItem(name)?.value ?? "";
const checked = (form, name) => form.elements.namedItem(name)?.checked === true;

export function readConfiguration(form) {
  const target = value(form, "target");
  const mode = value(form, "mode");
  const infrastructure =
    target === "native"
      ? "external"
      : mode === "basic"
        ? "managed"
        : value(form, "infrastructure");
  const configuration = {
    target,
    mode,
    directory: value(form, "directory").trim(),
    publicUrl: value(form, "publicUrl").trim(),
    proxy: value(form, "proxy"),
    httpPort: Number(value(form, "httpPort")),
    backendPort: Number(value(form, "backendPort")),
    infrastructure,
  };
  if (mode === "advanced" && value(form, "dataDirectory").trim())
    configuration.dataDirectory = value(form, "dataDirectory").trim();
  if (checked(form, "updaterAutostart")) {
    configuration.updaterAutostart = true;
    configuration.updaterPublicKeyFile = value(
      form,
      "updaterPublicKeyFile",
    ).trim();
  }
  if (infrastructure === "external") {
    configuration.postgres = {
      host: value(form, "postgresHost").trim(),
      port: Number(value(form, "postgresPort")),
      database: value(form, "postgresDatabase").trim(),
      username: value(form, "postgresUsername").trim(),
      password: value(form, "postgresPassword"),
      tls: checked(form, "postgresTls"),
    };
    configuration.redis = {
      host: value(form, "redisHost").trim(),
      port: Number(value(form, "redisPort")),
      username: value(form, "redisUsername").trim(),
      password: value(form, "redisPassword"),
      tls: checked(form, "redisTls"),
      database: Number(value(form, "redisDatabase")),
    };
  }
  return configuration;
}

/** Browser validation helps the operator; the host remains authoritative for paths and connectivity. */
export function configurationError(configuration) {
  if (
    !["docker", "native"].includes(configuration.target) ||
    !["basic", "advanced"].includes(configuration.mode) ||
    !["automatic", "external"].includes(configuration.proxy)
  )
    return "INVALID_CONFIGURATION";
  if (
    configuration.updaterAutostart &&
    !absolutePath(configuration.updaterPublicKeyFile || "")
  )
    return "CONFIGURATION_INVALID_UPDATER";
  if (
    !absolutePath(configuration.directory) ||
    (configuration.dataDirectory && !absolutePath(configuration.dataDirectory))
  )
    return "ABSOLUTE_DIRECTORY_REQUIRED";
  try {
    const url = new URL(configuration.publicUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.pathname !== "/" && url.pathname !== "")
    )
      return "INVALID_PUBLIC_URL";
    if (
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      Number(url.port || 80) !== configuration.httpPort
    )
      return "LOCAL_URL_PORT_MISMATCH";
  } catch {
    return "INVALID_PUBLIC_URL";
  }
  if (
    !integer(configuration.httpPort, 1, 65535) ||
    !integer(configuration.backendPort, 1, 65535) ||
    (configuration.target === "native" &&
      configuration.httpPort === configuration.backendPort)
  )
    return "INVALID_PORT";
  if (
    !["managed", "external"].includes(configuration.infrastructure) ||
    (configuration.target === "native" &&
      configuration.infrastructure !== "external")
  )
    return "INVALID_CONFIGURATION";
  if (configuration.infrastructure === "external") {
    const postgres = configuration.postgres,
      redis = configuration.redis;
    if (
      !postgres ||
      !redis ||
      !host(postgres.host) ||
      !host(redis.host) ||
      !postgres.database ||
      !postgres.username ||
      !integer(postgres.port, 1, 65535) ||
      !integer(redis.port, 1, 65535) ||
      !integer(redis.database, 0, 15)
    )
      return "INVALID_CONNECTION";
  }
  return null;
}

export function safePanelUrl(input) {
  if (typeof input !== "string") return null;
  try {
    const url = new URL(input);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
      ? url.href
      : null;
  } catch {
    return null;
  }
}

/** Only explicitly public fields may reach a review screen. Never stringify connection objects. */
export function summaryRows(summary) {
  if (!summary || typeof summary !== "object" || Array.isArray(summary))
    return [];
  const definitions = [
    ["target", "target"],
    ["mode", "mode"],
    ["directory", "directory"],
    ["dataDirectory", "dataDirectory"],
    ["publicUrl", "publicUrl"],
    ["proxy", "proxy"],
    ["httpPort", "httpPort"],
    ["backendPort", "backendPort"],
    ["infrastructure", "infrastructure"],
    ["updaterAutostart", "updaterAutostart"],
    ["updaterPublicKeyFile", "updaterPublicKeyFile"],
    ["postgres.host", "postgresHost"],
    ["postgres.port", "postgresPort"],
    ["postgres.database", "database"],
    ["postgres.username", "postgresUsername"],
    ["postgres.tls", "postgresTls"],
    ["redis.host", "redisHost"],
    ["redis.port", "redisPort"],
    ["redis.username", "redisUsername"],
    ["redis.tls", "redisTls"],
    ["redis.database", "redisDatabase"],
  ];
  return definitions.flatMap(([path, label]) => {
    const item = Object.hasOwn(summary, path)
      ? summary[path]
      : path
          .split(".")
          .reduce(
            (record, key) =>
              record && typeof record === "object" && Object.hasOwn(record, key)
                ? record[key]
                : undefined,
            summary,
          );
    return ["string", "number", "boolean"].includes(typeof item)
      ? [{ label, value: item }]
      : [];
  });
}
