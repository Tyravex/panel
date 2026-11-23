import { beforeEach, expect, it, vi } from "vitest";
import { runtimeUploadTasks } from "../runtimeUploads";
const mocks = vi.hoisted(() => ({ command: vi.fn(), upload: vi.fn() }));
vi.mock("@/features/services/workspace/api/workspaceApi", () => ({
  workspaceCommand: mocks.command,
  uploadRuntimeFile: mocks.upload,
}));
beforeEach(() => vi.resetAllMocks());
it("preflights all selected files before creating folders or uploading", () => {
  expect(() =>
    runtimeUploadTasks("service", "/", [
      new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.bin"),
    ]),
  ).toThrow("FILE_TOO_LARGE");
  expect(mocks.command).not.toHaveBeenCalled();
  expect(mocks.upload).not.toHaveBeenCalled();
});
it("creates nested folders and supports empty dropped folders", async () => {
  mocks.command.mockResolvedValue({});
  mocks.upload.mockResolvedValue({});
  const file = new File(["hello"], "bot.js");
  const tasks = runtimeUploadTasks(
    "service",
    "/",
    [file],
    ["bot/src/bot.js"],
    ["empty"],
  );
  for (const task of tasks) await task.run(() => {});
  expect(mocks.command).toHaveBeenCalledWith("service", "files.mkdir", {
    path: "/empty",
  });
  expect(mocks.command).toHaveBeenCalledWith("service", "files.mkdir", {
    path: "/bot/src",
  });
  expect(mocks.upload).toHaveBeenCalledWith(
    "service",
    "/bot/src/bot.js",
    file,
    "",
    expect.any(Function),
  );
});
it("does not continue past an unknown folder-creation outcome", async () => {
  mocks.command.mockRejectedValue(new Error("WORKSPACE_OUTCOME_UNKNOWN"));
  const task = runtimeUploadTasks(
    "service",
    "/",
    [new File(["bot"], "bot.js")],
    ["nested/bot.js"],
  )[0];
  await expect(task.run(() => {})).rejects.toThrow("WORKSPACE_OUTCOME_UNKNOWN");
  expect(mocks.upload).not.toHaveBeenCalled();
  expect(mocks.command).toHaveBeenCalledTimes(1);
});
