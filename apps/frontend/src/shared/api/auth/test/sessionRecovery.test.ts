import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { beforeEach, expect, it, vi } from "vitest";
import {
  installSessionRecovery,
  type SessionSnapshot,
} from "../sessionRecovery";

const response = (config: InternalAxiosRequestConfig, status = 200) => ({
  config,
  status,
  statusText: String(status),
  headers: {},
  data: { success: true },
});
const unauthorized = (config: InternalAxiosRequestConfig, status = 401) =>
  new AxiosError(
    "Unauthorized",
    "ERR_BAD_REQUEST",
    config,
    undefined,
    response(config, status),
  );
let state: SessionSnapshot;
beforeEach(() => {
  state = { userId: 42, version: 1, active: true };
});
function setup(
  adapter: (
    config: InternalAxiosRequestConfig,
  ) => Promise<ReturnType<typeof response>>,
) {
  const client = axios.create({
    baseURL: "http://localhost:3000",
    withCredentials: true,
    adapter,
  });
  const expired = vi.fn(() => {
    state = { userId: null, version: state.version + 1, active: false };
  });
  installSessionRecovery(client, { snapshot: () => ({ ...state }), expired });
  return { client, expired };
}
it("shares one refresh for parallel appearance and service requests and retries each once", async () => {
  let valid = false;
  let refreshes = 0;
  const attempts = new Map<string, number>();
  const { client, expired } = setup(async (config) => {
    if (config.url === "/auth/refresh") {
      refreshes++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      valid = true;
      return response(config);
    }
    attempts.set(config.url!, 1 + (attempts.get(config.url!) ?? 0));
    if (!valid) throw unauthorized(config);
    return response(config);
  });
  const results = await Promise.all([
    client.get("/themes/available"),
    client.get("/user/service-appearance"),
    client.get("/services"),
  ]);
  expect(results.every((result) => result.status === 200)).toBe(true);
  expect(refreshes).toBe(1);
  expect([...attempts.values()]).toEqual([2, 2, 2]);
  expect(expired).not.toHaveBeenCalled();
});
it("expires a revoked session once without a refresh loop", async () => {
  const refreshes = vi.fn();
  const { client, expired } = setup(async (config) => {
    if (config.url === "/auth/refresh") refreshes();
    throw unauthorized(config);
  });
  await Promise.allSettled([
    client.get("/themes/available"),
    client.get("/services"),
  ]);
  expect(refreshes).toHaveBeenCalledOnce();
  expect(expired).toHaveBeenCalledOnce();
  await expect(client.get("/themes/available")).rejects.toThrow();
  expect(refreshes).toHaveBeenCalledOnce();
});
it("does not refresh failed login credentials", async () => {
  let calls = 0;
  const { client, expired } = setup(async (config) => {
    calls++;
    throw unauthorized(config);
  });
  await expect(
    client.post("/auth/login", {
      usernameOrEmail: "tester",
      password: "wrong",
    }),
  ).rejects.toThrow();
  expect(calls).toBe(1);
  expect(expired).not.toHaveBeenCalled();
});
it("expires a session if a replay still returns 401", async () => {
  let calls = 0;
  const { client, expired } = setup(async (config) => {
    calls++;
    if (config.url === "/auth/refresh") return response(config);
    throw unauthorized(config);
  });
  await expect(client.get("/themes/available")).rejects.toThrow();
  expect(calls).toBe(3);
  expect(expired).toHaveBeenCalledOnce();
});
it("does not sign out a new account or replay an old account request after delayed recovery", async () => {
  let release!: () => void;
  let calls = 0;
  const { client, expired } = setup(async (config) => {
    calls++;
    if (config.url === "/auth/refresh") {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return response(config);
    }
    throw unauthorized(config);
  });
  const result = client.get("/themes/available").catch((error) => error);
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  state = { userId: 7, version: 2, active: true };
  release();
  await result;
  expect(calls).toBe(2);
  expect(expired).not.toHaveBeenCalled();
});
it("keeps the account state during a temporary refresh failure", async () => {
  const { client, expired } = setup(async (config) => {
    throw unauthorized(config, config.url === "/auth/refresh" ? 503 : 401);
  });
  await expect(client.get("/themes/available")).rejects.toMatchObject({
    response: { status: 503 },
  });
  expect(expired).not.toHaveBeenCalled();
});
it("recovers a session bootstrap without an in-memory user yet", async () => {
  state = { userId: null, version: 0, active: true };
  let valid = false;
  const { client } = setup(async (config) => {
    if (config.url === "/auth/refresh") {
      valid = true;
      return response(config);
    }
    if (!valid) throw unauthorized(config);
    return response(config);
  });
  await expect(client.get("/auth/me")).resolves.toMatchObject({ status: 200 });
});
it("does not refresh a second time for a delayed 401 from before the successful refresh", async () => {
  let valid = false,
    refreshes = 0,
    lateAttempts = 0;
  let release!: () => void;
  const { client } = setup(async (config) => {
    if (config.url === "/auth/refresh") {
      refreshes++;
      valid = true;
      return response(config);
    }
    if (config.url === "/late" && lateAttempts++ === 0) {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      throw unauthorized(config);
    }
    if (!valid) throw unauthorized(config);
    return response(config);
  });
  const late = client.get("/late");
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  await client.get("/first");
  release();
  await late;
  expect(refreshes).toBe(1);
  expect(lateAttempts).toBe(2);
});
