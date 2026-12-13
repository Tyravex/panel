export class InstallerError extends Error {
  constructor(code = "REQUEST_FAILED", status = 0) {
    super("Installer request failed");
    this.code = typeof code === "string" && /^[A-Z0-9_]{1,100}$/.test(code) ? code : "REQUEST_FAILED";
    this.status = status;
  }
}

/** Operator credentials are scoped to this in-memory client, never to a URL or persistent store. */
export function createInstallerApi(fetcher = globalThis.fetch.bind(globalThis)) {
  let token = "";
  const setToken = (value) => { token = typeof value === "string" ? value.trim() : ""; };
  const request = async (path, method = "GET", body) => {
    if (!/^[a-f0-9]{64}$/i.test(token)) throw new InstallerError("TOKEN_REQUIRED");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), method === "GET" ? 10000 : 45000);
    try {
      const response = await fetcher(`/api/host-setup/${path}`, {
        method, credentials: "omit", cache: "no-store", signal: controller.signal,
        headers: { "X-Tyravex-Installer-Token": token, ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      let value;
      try { value = await response.json(); } catch { throw new InstallerError("INVALID_RESPONSE", response.status); }
      if (!response.ok) throw new InstallerError(value?.code, response.status);
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new InstallerError("INVALID_RESPONSE", response.status);
      return value;
    } catch (error) {
      if (error instanceof InstallerError) throw error;
      throw new InstallerError("CONNECTION_LOST");
    } finally { clearTimeout(timer); }
  };
  return {
    setToken,
    meta: () => request("meta"),
    status: () => request("status"),
    test: (configuration, kind) => request("test-connection", "POST", { configuration, kind }),
    check: (configuration) => request("check", "POST", { configuration }),
    apply: (planId) => request("apply", "POST", { planId, confirmation: true, allowMigrations: true }),
    clear: () => { token = ""; },
  };
}
