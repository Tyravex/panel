import { createConfiguratorView } from "./view.js";
import { createInstallerApi, InstallerError } from "./api.js";
import { readConfiguration, configurationError } from "./form.js";

const jobStates = ["RUNNING", "SUCCEEDED", "FAILED", "UNKNOWN"];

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

  const {
    renderMessage,
    updateVisibility,
    renderControls,
    renderProgress,
    languageMenu,
    renderTests,
    renderPlan,
    renderJob,
    renderLanguage,
  } = createConfiguratorView({
    doc,
    byId,
    form,
    state,
    text,
    t,
    codeText,
    jobLocked,
    getCopyright: () => copyright,
  });

  function message(code) {
    state.message = code;
    renderMessage();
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
