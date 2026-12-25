import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/shared/api/client";
import { adminDatabaseHostsApi } from "../api/adminDatabaseHostsApi";

vi.mock("@/shared/api/client", () => ({ api: { get: vi.fn() } }));
afterEach(() => vi.resetAllMocks());

it.each([
  null,
  [],
  { state: "ready" },
  { state: "ready", hosts: [null] },
  { state: "unknown", hosts: [] },
])(
  "rejects malformed responses before they reach the host list",
  async (data) => {
    vi.mocked(api.get).mockResolvedValue({ data });
    await expect(adminDatabaseHostsApi.list()).rejects.toThrow(
      "Invalid database host list response",
    );
  },
);

it.each(["ready", "migration-required"])(
  "accepts an empty %s list",
  async (state) => {
    vi.mocked(api.get).mockResolvedValue({ data: { state, hosts: [] } });
    await expect(adminDatabaseHostsApi.list()).resolves.toEqual({
      state,
      hosts: [],
    });
  },
);
