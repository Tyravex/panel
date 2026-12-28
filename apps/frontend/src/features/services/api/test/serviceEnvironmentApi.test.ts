import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerServiceEnvironmentApi } from "../serviceEnvironmentApi";
const mocks = vi.hoisted(() => ({ get: vi.fn(), command: vi.fn() }));
vi.mock("@/shared/api/client", () => ({
  api: { get: mocks.get, patch: vi.fn() },
}));
vi.mock("@/entities/service/api/workspace.api", () => ({
  workspaceCommand: mocks.command,
  decodeText: (value: string) => atob(value),
}));
beforeEach(() => vi.resetAllMocks());
describe("Owner environment file loading", () => {
  it("reads file values only after the owner metadata request succeeds", async () => {
    mocks.get.mockResolvedValue({
      data: { sourceFileReadable: true, configured: [] },
    });
    mocks.command.mockResolvedValue({
      contentBase64: btoa("BOT_MODE=test\nTOKEN=file-value"),
    });
    const result = await ownerServiceEnvironmentApi.load("service-1");
    expect(result.fileValues).toEqual({
      BOT_MODE: "test",
      TOKEN: "file-value",
    });
    expect(result.fileStatus).toBe("loaded");
  });
  it("does not fetch files when access is rejected", async () => {
    mocks.get.mockRejectedValue(new Error("Forbidden"));
    await expect(
      ownerServiceEnvironmentApi.load("other-service"),
    ).rejects.toThrow();
    expect(mocks.command).not.toHaveBeenCalled();
  });
  it("keeps manual configuration available when .env is missing", async () => {
    mocks.get.mockResolvedValue({
      data: { sourceFileReadable: true, configured: [] },
    });
    mocks.command.mockRejectedValue(new Error("FILE_NOT_FOUND"));
    expect(
      (await ownerServiceEnvironmentApi.load("service-1")).fileStatus,
    ).toBe("missing");
  });
});
