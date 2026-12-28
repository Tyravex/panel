import { safePanelUrl, summaryRows } from "./form.js";

const enumLabels = {
  docker: "docker",
  native: "native",
  basic: "basic",
  advanced: "advanced",
  automatic: "automaticProxy",
  external: "external",
  managed: "managed",
};

// Render the live state object without owning requests, polling, installation locks or credentials.
export function createConfiguratorView({
  doc,
  byId,
  form,
  state,
  text,
  t,
  codeText,
  jobLocked,
  getCopyright,
}) {
  function renderMessage() {
    const node = byId("global-message");
    node.hidden = !state.message;
    if (state.message) text(node, codeText(state.message));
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
      getCopyright().replaceAll("{{year}}", String(new Date().getFullYear())),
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
  return {
    renderMessage,
    updateVisibility,
    renderControls,
    renderProgress,
    languageMenu,
    renderTests,
    renderPlan,
    renderJob,
    renderLanguage,
  };
}
