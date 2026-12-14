(async () => {
  const data = await fetch("/update-recovery-translations.json").then(
    (response) => response.json(),
  );
  const language = (
    localStorage.getItem("i18nextLng") ||
    navigator.language ||
    "en"
  ).startsWith("pl")
    ? "pl"
    : "en";
  const t = data[language];
  document.documentElement.lang = language;
  document.getElementById("footer").textContent = t.copyright.replace(
    "{{year}}",
    String(new Date().getFullYear()),
  );
  for (const [id, value] of Object.entries({
    title: t.title,
    message: t.reconnecting,
    help: t.offlineHelp,
  }))
    document.getElementById(id).textContent = value;
  try {
    const row = JSON.parse(
      localStorage.getItem("tyravex-update-recovery-v1") || "null",
    );
    if (
      row &&
      Date.now() - row.savedAt < 86400000 &&
      /^[0-9a-zA-Z.-]{1,60}$/.test(row.version)
    ) {
      document.getElementById("version").textContent = row.version;
      document.getElementById("phase").textContent =
        t.lastKnown +
        ": " +
        (data[language].hostPhases[row.phase] || t.phases.RECONNECTING);
    }
  } catch {
    /* The shell remains usable without local storage. */
  }
  const poll = async () => {
    try {
      const response = await fetch("/api/status/build", {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok && (await response.json()).healthy === true) {
        // The authenticated installer receipt, not this public probe, decides success.
        window.location.reload();
        return;
      }
    } catch {
      /* A restart is not a failed deployment. */
    }
    setTimeout(poll, 3000);
  };
  setTimeout(poll, 3000);
})();
