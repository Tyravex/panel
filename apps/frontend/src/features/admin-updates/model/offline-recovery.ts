export async function prepareRecoveryPage(): Promise<void> {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  try {
    // This worker caches only a public recovery page; API responses are never cached.
    const registration = await navigator.serviceWorker.register(
      "/update-recovery-worker.js",
      { scope: "/" },
    );
    const ready = registration.active
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          const worker = registration.installing ?? registration.waiting;
          if (!worker) return resolve();
          worker.addEventListener("statechange", () => {
            if (worker.state === "activated") resolve();
          });
        });
    await Promise.race([
      ready,
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
  } catch {
    /* Installation can proceed when offline recovery is unavailable. */
  }
}
