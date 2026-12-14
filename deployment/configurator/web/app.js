import { createInstallerApi, InstallerError } from "./api.js";
import {
  readConfiguration,
  configurationError,
  safePanelUrl,
  summaryRows,
} from "./form.js";

const jobStates = ["RUNNING", "SUCCEEDED", "FAILED", "UNKNOWN"];
const enumLabels = {
  docker: "docker",
  native: "native",
  basic: "basic",
  advanced: "advanced",
  automatic: "automaticProxy",
  external: "external",
  managed: "managed",
};
const fallback = {
  genericError:
    "The installer could not complete this request. Review the configuration and try again.",
  localeError:
    "Translations could not be loaded. Check the installer connection and reload this page.",
};

export function mountConfigurator(options = {}) {
  const doc = options.document ?? globalThis.document;
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
  const api = createInstallerApi(fetcher);
  let storage = options.storage;
  if (!storage) {
    try {
      storage = globalThis.localStorage;
    } catch {
      storage = null;
    }
  }
  const byId = (id) => doc.getElementById(id);
  const form = byId("configuration-form");
  const state = {
    connected: false,
    busy: false,
    statusPending: false,
    plan: null,
    job: null,
    uncertain: false,
    appliedPlan: null,
    revision: 0,
    language: "en",
    strings: fallback,
    message: null,
    connectionMessage: null,
    tests: {},
    meta: null,
  };
  let pollTimer = null,
    expiryTimer = null,
    destroyed = false,
    languageRevision = 0;
  let copyright = byId("host-copyright").dataset.copyrightTemplate;
  byId("host-copyright").textContent = copyright.replaceAll(
    "{{year}}",
    String(new Date().getFullYear()),
  );
  const listeners = [];
  const listen = (element, event, handler) => {
    element.addEventListener(event, handler);
    listeners.push(() => element.removeEventListener(event, handler));
  };
  const text = (element, value) => {
    element.textContent = String(value);
  };
  const t = (key, defaultValue = key) =>
    Object.hasOwn(state.strings, key) && typeof state.strings[key] === "string"
      ? state.strings[key]
      : defaultValue;
  const codeText = (code) =>
    /^[A-Z0-9_]{1,100}$/.test(code ?? "")
      ? t(`code_${code}`, t("genericError", fallback.genericError))
      : t("genericError", fallback.genericError);
  const jobLocked = () =>
    state.uncertain ||
    state.job?.state === "RUNNING" ||
    state.job?.state === "UNKNOWN" ||
    state.job?.state === "SUCCEEDED";

  function message(code) {
    state.message = code;
    renderMessage();
  }
  function renderMessage() {
    const node = byId("global-message");
    node.hidden = !state.message;
    if (state.message) text(node, codeText(state.message));
  }
  function invalidatePlan(code = null, hide = true) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
    const hadPlan = state.plan !== null;
    state.plan = null;
    byId("confirm-new").checked = false;
    byId("confirm-migrations").checked = false;
    if (hide) {
      byId("plan-section").hidden = true;
      byId("plan-summary").replaceChildren();
      byId("plan-checks").replaceChildren();
      byId("plan-actions").replaceChildren();
    }
    if (code && hadPlan) message(code);
    renderControls();
  }
  function updateVisibility() {
    byId("updater-key-field").hidden =
      !form.elements.namedItem("updaterAutostart").checked;
    const native = byId("target").value === "native",
      advanced = byId("mode").value === "advanced";
    const infrastructure = byId("infrastructure");
    infrastructure.querySelector('option[value="managed"]').disabled = native;
    if (native) infrastructure.value = "external";
    else if (!advanced) infrastructure.value = "managed";
    byId("infrastructure-field").hidden = !native && !advanced;
    byId("external-services").hidden = infrastructure.value !== "external";
    byId("advanced-fields").hidden = !advanced;
    byId("backend-port-field").hidden = !native;
    byId("native-help").hidden = !native;
    byId("basic-docker-help").hidden = native || advanced;
    byId("external-proxy-help").hidden = byId("proxy").value !== "external";
    for (const element of doc.querySelectorAll(".advanced-detail"))
      element.hidden = !advanced;
  }
  function renderControls() {
    const locked = !state.connected || state.busy || jobLocked();
    byId("configuration-fields").disabled = locked;
    byId("operator-token").disabled = state.busy || jobLocked();
    byId("unlock").disabled = state.busy || jobLocked();
    byId("confirm-new").disabled =
      !state.plan?.ready || state.busy || jobLocked();
    byId("confirm-migrations").disabled =
      !state.plan?.ready || state.busy || jobLocked();
    byId("apply-plan").disabled =
      !state.connected ||
      !state.plan?.ready ||
      Date.parse(state.plan.expiresAt) <= Date.now() ||
      state.appliedPlan === state.plan?.planId ||
      !byId("confirm-new").checked ||
      !byId("confirm-migrations").checked ||
      state.busy ||
      jobLocked();
    byId("refresh-status").disabled =
      !state.connected || state.statusPending || state.busy;
    const connection = byId("connection-message");
    connection.hidden = !state.connectionMessage;
    if (state.connectionMessage) text(connection, t(state.connectionMessage));
    renderProgress();
  }
  function renderProgress() {
    const stages = [...doc.querySelectorAll("[data-host-step]")];
    const visible = stages.filter(
      (node) =>
        node.dataset.hostStep !== "services" ||
        !byId("external-services").hidden,
    );
    const active = state.job
      ? "job"
      : state.plan
        ? "plan"
        : state.connected
          ? "configuration"
          : "unlock";
    const current = visible.findIndex(
      (node) => node.dataset.hostStep === active,
    );
    for (const node of stages) node.hidden = !visible.includes(node);
    visible.forEach((node, index) => {
      const done =
        index < current ||
        (state.job?.state === "SUCCEEDED" && index === current);
      node.dataset.state = done ? "done" : "";
      if (index === current) node.setAttribute("aria-current", "step");
      else node.removeAttribute("aria-current");
      text(
        node.querySelector(".setup-step-index"),
        done ? "\u2713" : index + 1,
      );
      const sectionIndex = doc.querySelector(
        `[data-host-index="${node.dataset.hostStep}"]`,
      );
      if (sectionIndex) text(sectionIndex, index + 1);
    });
  }
  function languageMenu(open, focus = false) {
    byId("language-options").hidden = !open;
    byId("language-trigger").setAttribute("aria-expanded", String(open));
    if (focus) byId("language-trigger").focus();
  }
  function renderTests() {
    for (const kind of ["postgres", "redis"]) {
      const node = byId(`${kind}-result`),
        result = state.tests[kind];
      node.hidden = !result;
      if (result) {
        node.className = `test-result status-${result.ok ? "passed" : result.code === "DEPENDENCIES_MISSING" ? "warning" : "failed"}`;
        text(node, result.ok ? t("connectionPassed") : codeText(result.code));
      }
    }
  }
  function renderPlan() {
    if (!state.plan) return;
    const plan = state.plan;
    byId("plan-section").hidden = false;
    const expires = new Date(plan.expiresAt).toLocaleTimeString(
      state.language === "pl" ? "pl-PL" : "en-GB",
    );
    text(byId("plan-expiry"), t("expiresAt").replace("{{time}}", expires));
    byId("plan-summary").replaceChildren();
    for (const row of summaryRows(plan.summary)) {
      const wrapper = doc.createElement("div"),
        label = doc.createElement("dt"),
        value = doc.createElement("dd");
      text(label, t(row.label));
      const display =
        typeof row.value === "boolean"
          ? t(row.value ? "yes" : "no")
          : row.label === "proxy" && row.value === "external"
            ? t("externalProxy")
            : ["target", "mode", "proxy", "infrastructure"].includes(
                  row.label,
                ) && Object.hasOwn(enumLabels, row.value)
              ? t(enumLabels[row.value])
              : row.value;
      text(value, display);
      wrapper.append(label, value);
      byId("plan-summary").append(wrapper);
    }
    byId("plan-checks").replaceChildren();
    for (const check of plan.checks) {
      const row = doc.createElement("li"),
        label = doc.createElement("span"),
        status = doc.createElement("span");
      const safeStatus = ["passed", "warning", "failed"].includes(check.status)
        ? check.status
        : "failed";
      const port = /^port-(tcp|udp)-([0-9]{1,5})$/.exec(check.key ?? "");
      text(
        label,
        port
          ? `${t("check_port")} ${port[1].toUpperCase()} ${port[2]}`
          : t(`check_${check.key}`, t("hostCheck")),
      );
      text(
        status,
        safeStatus === "passed"
          ? t("passed")
          : /^[A-Z0-9_]{1,100}$/.test(check.code ?? "")
            ? t(`code_${check.code}`, t(safeStatus))
            : t(safeStatus),
      );
      status.className = `status-${safeStatus}`;
      row.append(label, status);
      byId("plan-checks").append(row);
    }
    byId("plan-actions").replaceChildren();
    for (const action of plan.actions) {
      const row = doc.createElement("li");
      text(row, t(`action_${action}`, t("actionOther")));
      byId("plan-actions").append(row);
    }
    renderControls();
  }
  function renderJob() {
    const job = state.job;
    byId("job-section").hidden = !job && !state.uncertain;
    if (!job && !state.uncertain) return;
    const current = job?.state ?? "UNKNOWN";
    text(byId("job-state"), t(`state_${current}`, t("state_UNKNOWN")));
    byId("job-state").className =
      `job-state status-${current === "SUCCEEDED" ? "passed" : current === "FAILED" || current === "UNKNOWN" ? "warning" : "passed"}`;
    text(byId("job-phase"), t(`phase_${job?.phase}`, t("phase_PENDING")));
    byId("job-events").replaceChildren();
    for (const event of Array.isArray(job?.events)
      ? job.events.slice(-32)
      : []) {
      const row = doc.createElement("li");
      text(row, t(`phase_${event.phase}`, t("phase_PENDING")));
      byId("job-events").append(row);
    }
    const note =
      current === "UNKNOWN"
        ? t("unknownHelp")
        : current === "FAILED"
          ? codeText(job.code)
          : current === "SUCCEEDED"
            ? t("successHelp")
            : null;
    byId("job-note").hidden = !note;
    if (note) text(byId("job-note"), note);
    const url = current === "SUCCEEDED" ? safePanelUrl(job?.url) : null;
    byId("open-panel").hidden = !url;
    byId("open-panel").href = url ?? "/";
    renderControls();
  }
  function renderLanguage() {
    text(
      byId("host-copyright"),
      copyright.replaceAll("{{year}}", String(new Date().getFullYear())),
    );
    doc.documentElement.lang = state.language;
    doc.title = t("documentTitle", "Tyravex | Host installation");
    for (const node of doc.querySelectorAll("[data-i18n]")) {
      const key = node.dataset.i18n;
      if (typeof state.strings[key] === "string")
        text(node, state.strings[key]);
    }
    for (const node of doc.querySelectorAll("[data-i18n-aria]"))
      node.setAttribute("aria-label", t(node.dataset.i18nAria));
    for (const button of doc.querySelectorAll("[data-language]"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.language === state.language),
      );
    text(
      byId("current-language-name"),
      state.language === "pl" ? "Polski" : "English",
    );
    const flag = doc.querySelector(`[data-language="${state.language}"] svg`);
    if (flag)
      byId("current-language-flag").replaceChildren(flag.cloneNode(true));
    renderMessage();
    renderTests();
    renderPlan();
    renderJob();
    renderControls();
  }
  async function loadLanguage(language) {
    const revision = ++languageRevision;
    try {
      const response = await fetcher(`/assets/i18n/${language}.json`, {
        cache: "no-store",
        credentials: "omit",
      });
      if (!response.ok) throw new Error("Unavailable translations");
      const bundle = await response.json();
      if (
        !bundle?.hostSetup ||
        typeof bundle.hostSetup !== "object" ||
        Array.isArray(bundle.hostSetup)
      )
        throw new Error("Invalid translations");
      if (destroyed || revision !== languageRevision) return;
      state.language = language;
      state.strings = { ...fallback, ...bundle.hostSetup };
      if (typeof bundle.common?.copyright === "string")
        copyright = bundle.common.copyright;
      renderLanguage();
    } catch {
      if (destroyed || revision !== languageRevision) return;
      if (language !== "en") return loadLanguage("en");
      state.strings = fallback;
      text(byId("global-message"), fallback.localeError);
      byId("global-message").hidden = false;
    }
  }
  function schedulePoll() {
    clearTimeout(pollTimer);
    if (
      !destroyed &&
      state.connected &&
      (state.job?.state === "RUNNING" || (state.uncertain && !state.job))
    )
      pollTimer = setTimeout(() => {
        void refreshStatus();
      }, options.pollInterval ?? 2000);
  }
  function acceptJob(job) {
    if (!job || !jobStates.includes(job.state))
      throw new InstallerError("INVALID_RESPONSE");
    state.job = job;
    state.uncertain = false;
    renderJob();
  }
  async function refreshStatus() {
    if (!state.connected || state.statusPending || destroyed) return;
    const revision = state.revision;
    state.statusPending = true;
    renderControls();
    try {
      const result = await api.status();
      if (destroyed || !state.connected) return;
      if (result.job !== null) acceptJob(result.job);
      else if (!state.uncertain && revision === state.revision) {
        state.job = null;
        renderJob();
      }
    } catch (error) {
      if (!destroyed) message(error.code ?? "REQUEST_FAILED");
    } finally {
      state.statusPending = false;
      if (!destroyed) {
        renderControls();
        schedulePoll();
      }
    }
  }
  async function unlock(event) {
    event.preventDefault();
    if (state.busy || jobLocked()) return;
    const token = byId("operator-token").value.trim();
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      message("TOKEN_REQUIRED");
      return;
    }
    const revision = state.revision;
    api.setToken(token);
    state.busy = true;
    state.connectionMessage = null;
    message(null);
    renderControls();
    try {
      const meta = await api.meta();
      if (destroyed || revision !== state.revision) return;
      if (typeof meta.defaultDirectory !== "string")
        throw new InstallerError("INVALID_RESPONSE");
      const firstUnlock = state.meta === null;
      state.meta = meta;
      for (const [id, value] of [
        ["directory", meta.defaultDirectory],
        ["public-url", meta.defaultPublicUrl],
        ["http-port", meta.defaultHttpPort],
        ["backend-port", meta.defaultBackendPort],
      ])
        if (value !== undefined && (firstUnlock || !byId(id).value))
          byId(id).value = String(value);
      state.connected = true;
      state.connectionMessage = "connected";
      updateVisibility();
      await refreshStatus();
    } catch (error) {
      if (!destroyed) {
        state.connected = false;
        api.clear();
        message(error.code ?? "REQUEST_FAILED");
      }
    } finally {
      if (!destroyed) {
        state.busy = false;
        renderControls();
      }
    }
  }
  function checkedConfiguration() {
    const configuration = readConfiguration(form),
      invalid = configurationError(configuration);
    if (invalid) {
      message(invalid);
      return null;
    }
    return configuration;
  }
  async function testConnection(kind) {
    if (!state.connected || state.busy || jobLocked()) return;
    const configuration = checkedConfiguration();
    if (!configuration || configuration.infrastructure !== "external") return;
    const revision = state.revision;
    state.busy = true;
    message(null);
    renderControls();
    try {
      const result = await api.test(configuration, kind);
      if (!destroyed && revision === state.revision) {
        state.tests[kind] = { ok: result.ok === true, code: result.code };
        renderTests();
      }
    } catch (error) {
      if (!destroyed && revision === state.revision) {
        state.tests[kind] = { ok: false, code: error.code };
        renderTests();
      }
    } finally {
      if (!destroyed) {
        state.busy = false;
        renderControls();
      }
    }
  }
  async function checkPlan(event) {
    event.preventDefault();
    if (!state.connected || state.busy || jobLocked()) return;
    const configuration = checkedConfiguration();
    if (!configuration) return;
    invalidatePlan();
    message(null);
    state.busy = true;
    renderControls();
    const revision = state.revision;
    try {
      const result = await api.check(configuration);
      if (destroyed || revision !== state.revision) return;
      if (
        typeof result.planId !== "string" ||
        !/^[a-f0-9-]{36}$/i.test(result.planId) ||
        !Number.isFinite(Date.parse(result.expiresAt)) ||
        Date.parse(result.expiresAt) <= Date.now() ||
        !Array.isArray(result.checks) ||
        !Array.isArray(result.actions)
      )
        throw new InstallerError("INVALID_RESPONSE");
      state.plan = {
        ...result,
        ready:
          result.ready === true &&
          result.checks.every((check) =>
            ["passed", "warning"].includes(check.status),
          ),
      };
      renderPlan();
      expiryTimer = setTimeout(
        () => {
          invalidatePlan("PLAN_EXPIRED", false);
        },
        Math.min(Date.parse(result.expiresAt) - Date.now(), 2147483647),
      );
    } catch (error) {
      if (!destroyed && revision === state.revision)
        message(error.code ?? "REQUEST_FAILED");
    } finally {
      if (!destroyed) {
        state.busy = false;
        renderControls();
      }
    }
  }
  async function applyPlan() {
    renderControls();
    if (byId("apply-plan").disabled) return;
    const plan = state.plan;
    state.appliedPlan = plan.planId;
    state.busy = true;
    message(null);
    clearTimeout(expiryTimer);
    renderControls();
    try {
      const job = await api.apply(plan.planId);
      if (destroyed) return;
      acceptJob(job);
      byId("postgres-password").value = "";
      byId("redis-password").value = "";
      state.plan = null;
      byId("plan-section").hidden = true;
    } catch (error) {
      if (destroyed) return;
      state.plan = null;
      byId("plan-section").hidden = true;
      state.uncertain =
        !error.status || error.status >= 500 || error.status === 408;
      message(error.code ?? "REQUEST_FAILED");
      renderJob();
      if (state.uncertain) await refreshStatus();
    } finally {
      if (!destroyed) {
        state.busy = false;
        renderControls();
        schedulePoll();
      }
    }
  }
  listen(byId("unlock-form"), "submit", unlock);
  listen(byId("operator-token"), "input", () => {
    state.revision++;
    state.connected = false;
    state.connectionMessage = null;
    api.clear();
    invalidatePlan();
    renderControls();
  });
  const edit = (event) => {
    state.revision++;
    if (event.target.id === "mode" && event.target.value === "basic") {
      byId("proxy").value = "automatic";
      byId("http-port").value = String(state.meta?.defaultHttpPort ?? 8080);
      byId("backend-port").value = String(
        state.meta?.defaultBackendPort ?? 3001,
      );
    }
    updateVisibility();
    state.tests = {};
    renderTests();
    invalidatePlan("PLAN_CHANGED");
  };
  listen(form, "input", edit);
  listen(form, "change", edit);
  listen(form, "submit", checkPlan);
  listen(byId("test-postgres"), "click", () => {
    void testConnection("postgres");
  });
  listen(byId("test-redis"), "click", () => {
    void testConnection("redis");
  });
  listen(byId("apply-plan"), "click", () => {
    void applyPlan();
  });
  listen(byId("confirm-new"), "change", renderControls);
  listen(byId("confirm-migrations"), "change", renderControls);
  listen(byId("refresh-status"), "click", () => {
    void refreshStatus();
  });
  listen(byId("language-trigger"), "click", () =>
    languageMenu(byId("language-options").hidden),
  );
  listen(doc, "pointerdown", (event) => {
    if (!byId("language-picker").contains(event.target)) languageMenu(false);
  });
  listen(doc, "keydown", (event) => {
    if (event.key === "Escape" && !byId("language-options").hidden)
      languageMenu(false, true);
  });
  for (const button of doc.querySelectorAll("[data-language]"))
    listen(button, "click", () => {
      const language = button.dataset.language;
      languageMenu(false, true);
      try {
        storage?.setItem("tyravex.installer.language", language);
      } catch {
        /* Language persistence is optional. */
      }
      void loadLanguage(language);
    });
  const dismissTooltips = [];
  for (const button of doc.querySelectorAll("[data-tooltip]")) {
    const tooltip = byId(button.dataset.tooltip),
      group = button.closest(".field") ?? button;
    let hovered = false,
      focused = false,
      pinned = false,
      dismissed = false;
    const renderTooltip = () => {
      const expanded = !dismissed && (hovered || focused || pinned);
      tooltip.hidden = !expanded;
      button.setAttribute("aria-expanded", String(expanded));
    };
    listen(button, "mouseenter", () => {
      hovered = true;
      dismissed = false;
      renderTooltip();
    });
    // Keep the text open while the pointer moves from its trigger onto the help content.
    listen(group, "mouseleave", () => {
      hovered = false;
      renderTooltip();
    });
    listen(button, "focus", () => {
      focused = true;
      dismissed = false;
      renderTooltip();
    });
    listen(button, "blur", () => {
      focused = false;
      renderTooltip();
    });
    listen(button, "click", () => {
      pinned = !pinned;
      dismissed = !pinned;
      renderTooltip();
    });
    dismissTooltips.push(() => {
      pinned = false;
      dismissed = true;
      renderTooltip();
    });
  }
  listen(doc, "keydown", (event) => {
    if (event.key === "Escape")
      for (const dismiss of dismissTooltips) dismiss();
  });
  let language = "en";
  try {
    const saved = storage?.getItem("tyravex.installer.language");
    if (["en", "pl"].includes(saved)) language = saved;
  } catch {
    /* Restricted storage does not prevent setup. */
  }
  updateVisibility();
  renderControls();
  const ready = loadLanguage(language);
  return {
    ready,
    destroy() {
      destroyed = true;
      languageRevision++;
      clearTimeout(pollTimer);
      clearTimeout(expiryTimer);
      api.clear();
      for (const remove of listeners) remove();
      byId("operator-token").value = "";
      byId("postgres-password").value = "";
      byId("redis-password").value = "";
    },
  };
}

if (globalThis.document?.querySelector("[data-host-configurator]"))
  mountConfigurator();
