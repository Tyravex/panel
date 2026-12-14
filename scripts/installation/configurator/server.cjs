const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const PHASES = new Set([
  "CHECKING",
  "PREPARING",
  "DEPENDENCIES",
  "BUILDING",
  "CHECKING_DATABASE",
  "MIGRATING",
  "STARTING",
  "VERIFYING",
  "READY",
]);
const uncertainPhases = new Set(["MIGRATING", "STARTING", "VERIFYING"]);
function fault(code, status = 400) {
  return Object.assign(new Error(code), { status });
}
function errorCode(error, fallback) {
  const candidate = error?.code ?? error?.message;
  return typeof candidate === "string" &&
    /^[A-Z][A-Z0-9_]{0,80}$/.test(candidate)
    ? candidate
    : fallback;
}
function body(req) {
  if (
    (req.headers["content-type"] || "").split(";")[0].trim() !==
    "application/json"
  )
    return Promise.reject(fault("JSON_REQUIRED", 415));
  return new Promise((accept, reject) => {
    let bytes = 0,
      rejected = false;
    const chunks = [];
    req.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > 65536) {
        rejected = true;
        chunks.length = 0;
        reject(fault("REQUEST_TOO_LARGE", 413));
      } else if (!rejected) chunks.push(chunk);
    });
    req.once("end", () => {
      if (rejected) return;
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!value || typeof value !== "object" || Array.isArray(value))
          throw new Error();
        accept(value);
      } catch {
        reject(fault("INVALID_INPUT"));
      }
    });
    req.once("error", () => reject(fault("REQUEST_ABORTED")));
    req.once("aborted", () => reject(fault("REQUEST_ABORTED")));
  });
}
function exact(value, fields) {
  if (
    Object.keys(value).length !== fields.length ||
    fields.some((field) => !Object.hasOwn(value, field))
  )
    throw fault("INVALID_INPUT");
}
function json(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}
function publicReport(report) {
  const allowed = [
    "target",
    "mode",
    "directory",
    "dataDirectory",
    "publicUrl",
    "proxy",
    "httpPort",
    "backendPort",
    "infrastructure",
    "updaterAutostart",
    "updaterPublicKeyFile",
  ];
  const summary = Object.fromEntries(
    allowed
      .filter((key) =>
        ["string", "number", "boolean"].includes(typeof report.summary?.[key]),
      )
      .map((key) => [key, report.summary[key]]),
  );
  for (const section of ["postgres", "redis"])
    if (report.summary?.[section]) {
      summary[section] = Object.fromEntries(
        ["host", "port", "database", "username", "tls"]
          .filter((key) =>
            ["string", "number", "boolean"].includes(
              typeof report.summary[section][key],
            ),
          )
          .map((key) => [key, report.summary[section][key]]),
      );
    }
  const checks = (Array.isArray(report.checks) ? report.checks : [])
    .filter(
      (check) =>
        /^[a-zA-Z0-9._-]{1,80}$/.test(check.key) &&
        ["passed", "warning", "failed"].includes(check.status) &&
        /^[A-Z][A-Z0-9_]{0,80}$/.test(check.code),
    )
    .slice(0, 64)
    .map(({ key, status, code }) => ({ key, status, code }));
  return {
    summary,
    checks,
    ready:
      report.ready === true &&
      checks.length > 0 &&
      checks.every((check) => check.status !== "failed"),
    actions: (Array.isArray(report.actions) ? report.actions : [])
      .filter(
        (action) =>
          typeof action === "string" && /^[A-Z][A-Z0-9_]{0,80}$/.test(action),
      )
      .slice(0, 32),
  };
}
function staticFile(res, file, type) {
  try {
    if (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink())
      return json(res, 404, { code: "NOT_FOUND" });
    const content = fs.readFileSync(file);
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": content.length,
    });
    res.end(content);
  } catch {
    json(res, 404, { code: "NOT_FOUND" });
  }
}

function createHostSetupServer({
  session,
  sourceRoot = path.resolve(__dirname, "../../.."),
  adapters = {},
}) {
  const { validateConfiguration } = require("./configuration.cjs");
  const validate =
    adapters.validateConfiguration ||
    ((input) => validateConfiguration(input, { sourceRoot }));
  const inspect =
    adapters.inspectConfiguration ||
    require("./deployment.cjs").inspectConfiguration;
  const apply =
    adapters.applyInstallation || require("./deployment.cjs").applyInstallation;
  const test =
    adapters.testConnection || require("./connections.cjs").testConnection;
  const webRoot = path.join(sourceRoot, "deployment/configurator/web");
  let plan = null,
    job = null,
    preflight = false;
  const persistJob = () => {
    try {
      fs.writeFileSync(
        path.join(session.directory, `job-${job.jobId}.json`),
        JSON.stringify(job) + "\n",
        { mode: 0o600 },
      );
      return true;
    } catch {
      return false;
    }
  };
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    const address = server.address();
    const origin = `http://127.0.0.1:${address && typeof address !== "string" ? address.port : 0}`;
    try {
      if (req.headers.host !== new URL(origin).host)
        throw fault("HOST_NOT_ALLOWED", 403);
      if (!["GET", "POST"].includes(req.method))
        throw fault("METHOD_NOT_ALLOWED", 405);
      const url = new URL(req.url, origin);
      if (url.search) throw fault("QUERY_NOT_ALLOWED");
      if (req.method === "POST" && req.headers.origin !== origin)
        throw fault("ORIGIN_NOT_ALLOWED", 403);
      if (!url.pathname.startsWith("/api/host-setup/")) {
        if (req.method !== "GET") throw fault("NOT_FOUND", 404);
        if (url.pathname === "/" || url.pathname === "/host-setup")
          return staticFile(
            res,
            path.join(webRoot, "index.html"),
            "text/html; charset=utf-8",
          );
        if (url.pathname === "/assets/brand.png")
          return staticFile(
            res,
            path.join(
              sourceRoot,
              "apps/frontend/public/branding/tyravex-symbol.png",
            ),
            "image/png",
          );
        if (url.pathname === "/setup-layout.css")
          return staticFile(
            res,
            path.join(
              sourceRoot,
              "apps/frontend/src/features/setup/ui/layout/setup-layout.css",
            ),
            "text/css; charset=utf-8",
          );
        const locale = /^\/assets\/i18n\/(en|pl)\.json$/.exec(url.pathname);
        if (locale) {
          const root = path.join(
            sourceRoot,
            `apps/frontend/src/shared/i18n/locales/${locale[1]}`,
          );
          const bundle = JSON.parse(
            fs.readFileSync(path.join(root, "hostSetup.json"), "utf8"),
          );
          const common = JSON.parse(
            fs.readFileSync(path.join(root, "common.json"), "utf8"),
          ).common;
          return json(res, 200, {
            ...bundle,
            common: { copyright: common.copyright },
          });
        }
        if (/^\/[a-zA-Z0-9_-]+\.(js|css)$/.test(url.pathname))
          return staticFile(
            res,
            path.join(webRoot, url.pathname.slice(1)),
            url.pathname.endsWith(".js")
              ? "text/javascript; charset=utf-8"
              : "text/css; charset=utf-8",
          );
        throw fault("NOT_FOUND", 404);
      }
      const authorization = session.authorize(
        req.headers["x-tyravex-installer-token"],
      );
      if (authorization !== 200)
        throw fault(
          authorization === 429 ? "RATE_LIMITED" : "INSTALLER_TOKEN_REQUIRED",
          authorization,
        );
      const route = url.pathname.slice("/api/host-setup/".length);
      if (req.method === "GET" && route === "meta")
        return json(res, 200, {
          platform: process.platform,
          defaultDirectory: path.join(
            os.homedir(),
            `Tyravex-panel-${Date.now().toString(36)}`,
          ),
          defaultHttpPort: 8080,
          defaultBackendPort: 3001,
          defaultPublicUrl: "http://localhost:8080",
        });
      if (req.method === "GET" && route === "status")
        return json(res, 200, { job });
      if (req.method !== "POST") throw fault("NOT_FOUND", 404);
      const input = await body(req);
      if (route === "apply") {
        exact(input, ["planId", "confirmation", "allowMigrations"]);
        if (
          input.confirmation !== true ||
          input.allowMigrations !== true ||
          typeof input.planId !== "string"
        )
          throw fault("EXPLICIT_CONFIRMATION_REQUIRED");
      }
      if (job?.state === "RUNNING" || preflight) {
        if (
          route === "apply" &&
          job?.state === "RUNNING" &&
          input.planId === job.planId
        )
          return json(res, 202, job);
        throw fault("INSTALLATION_BUSY", 409);
      }
      if (route === "test-connection") {
        exact(input, ["configuration", "kind"]);
        if (!["postgres", "redis"].includes(input.kind))
          throw fault("INVALID_INPUT");
        plan = null;
        preflight = true;
        try {
          return json(
            res,
            200,
            await test(validate(input.configuration), input.kind),
          );
        } finally {
          preflight = false;
        }
      }
      if (route === "check") {
        exact(input, ["configuration"]);
        plan = null;
        preflight = true;
        try {
          const configuration = validate(input.configuration);
          const report = publicReport(
            await inspect(configuration, { sourceRoot }),
          );
          const id = randomUUID(),
            expiresAt = Date.now() + 10 * 60000;
          if (report.ready) plan = { id, expiresAt, configuration };
          return json(res, 200, {
            ...report,
            planId: id,
            expiresAt: new Date(expiresAt).toISOString(),
          });
        } finally {
          preflight = false;
        }
      }
      if (route === "apply") {
        exact(input, ["planId", "confirmation", "allowMigrations"]);
        if (input.confirmation !== true || input.allowMigrations !== true)
          throw fault("EXPLICIT_CONFIRMATION_REQUIRED");
        // A repeated apply receives its durable public outcome; it never replays mutations.
        if (job?.planId === input.planId) return json(res, 202, job);
        if (!plan || plan.id !== input.planId || plan.expiresAt < Date.now())
          throw fault("PLAN_EXPIRED", 409);
        const accepted = plan;
        plan = null;
        job = {
          jobId: randomUUID(),
          planId: accepted.id,
          state: "RUNNING",
          phase: "CHECKING",
          startedAt: new Date().toISOString(),
          events: [],
        };
        if (!persistJob()) {
          job.state = "FAILED";
          job.code = "INSTALLER_STATE_WRITE_FAILED";
          throw fault("INSTALLER_STATE_WRITE_FAILED", 503);
        }
        json(res, 202, job);
        void Promise.resolve()
          .then(() =>
            apply(accepted.configuration, {
              allowMigrations: true,
              sourceRoot,
              onPhase(phase) {
                if (!PHASES.has(phase)) return;
                job.phase = phase;
                job.events.push({ phase, at: new Date().toISOString() });
                job.events = job.events.slice(-32);
                if (!persistJob())
                  throw Object.assign(fault("INSTALLER_STATE_WRITE_FAILED"), {
                    uncertain: true,
                  });
              },
            }),
          )
          .then(() => {
            job.state = "SUCCEEDED";
            job.phase = "READY";
            job.url = accepted.configuration.publicUrl;
            job.finishedAt = new Date().toISOString();
            if (!persistJob()) {
              job.state = "UNKNOWN";
              job.code = "INSTALLER_STATE_WRITE_FAILED";
              delete job.url;
            }
          })
          .catch((error) => {
            job.state =
              uncertainPhases.has(job.phase) || error?.uncertain === true
                ? "UNKNOWN"
                : "FAILED";
            job.code = errorCode(error, "INSTALLATION_FAILED");
            job.finishedAt = new Date().toISOString();
            persistJob();
          });
        return;
      }
      throw fault("NOT_FOUND", 404);
    } catch (error) {
      if (!res.headersSent)
        json(
          res,
          Number.isInteger(error.status) &&
            error.status >= 400 &&
            error.status <= 599
            ? error.status
            : 400,
          { code: errorCode(error, "INSTALLER_REQUEST_FAILED") },
        );
    }
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;
  server.keepAliveTimeout = 5000;
  server.maxHeadersCount = 64;
  server.installationActive = () => job?.state === "RUNNING";
  return server;
}
module.exports = { createHostSetupServer };
