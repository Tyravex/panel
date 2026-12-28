import { beforeEach, describe, expect, it, vi } from "vitest";
import { environmentFileApi } from "../api/environmentFileApi";
const command = vi.hoisted(() => vi.fn());
vi.mock("@/entities/service/api/workspace.api", () => ({
  workspaceCommand: command,
  decodeText: (value: string) => atob(value),
  encodeText: (value: string) => btoa(value),
}));
beforeEach(() => vi.resetAllMocks());
describe("Environment file persistence", () => {
  it("uses the owner workspace and preserves the revision hash", async () => {
    command.mockResolvedValue({
      contentBase64: btoa("# keep comment\nTOKEN=file"),
      sha256: "observed-hash",
    });
    expect(await environmentFileApi().read("service-1")).toEqual({
      text: "# keep comment\nTOKEN=file",
      hash: "observed-hash",
      exists: true,
    });
    expect(command).toHaveBeenCalledWith(
      "service-1",
      "files.read",
      { path: "/.env" },
      undefined,
      false,
    );
  });
  it("distinguishes a missing file from a rejected read", async () => {
    command.mockRejectedValueOnce(new Error("FILE_NOT_FOUND"));
    expect(await environmentFileApi().read("service-1")).toEqual({
      text: "",
      hash: "",
      exists: false,
    });
    command.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(environmentFileApi().read("service-1")).rejects.toThrow(
      "Forbidden",
    );
  });
  it("writes literal content to the admin workspace using compare-and-swap", async () => {
    command.mockResolvedValue({ sha256: "new-hash" });
    const text = '# preserve comment\nTOKEN="$(not-executed)"\n';
    expect(
      await environmentFileApi(true).write("service-1", text, "old-hash"),
    ).toEqual({ hash: "new-hash", text });
    expect(command).toHaveBeenCalledWith(
      "service-1",
      "files.write",
      { path: "/.env", expectedHash: "old-hash", contentBase64: btoa(text) },
      undefined,
      true,
    );
  });
  it("propagates a revision conflict without an unconditional retry", async () => {
    command.mockRejectedValue(new Error("FILE_REVISION_CHANGED"));
    await expect(
      environmentFileApi().write("service-1", "TOKEN=new", "stale"),
    ).rejects.toThrow("FILE_REVISION_CHANGED");
    expect(command).toHaveBeenCalledTimes(1);
  });
  it("does not send oversized content or NUL bytes", async () => {
    for (const text of ["x".repeat(65537), "TOKEN=bad\0"])
      await expect(
        environmentFileApi().write("service-1", text, "hash"),
      ).rejects.toThrow();
    expect(command).not.toHaveBeenCalled();
  });
});
