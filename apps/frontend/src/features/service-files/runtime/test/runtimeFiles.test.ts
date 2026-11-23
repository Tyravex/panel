import { expect, it } from "vitest";
import {
  planRuntimeTransfer,
  relativeUploadPath,
  selectedRuntimeRoots,
} from "../runtimeFiles";
import type { RuntimeFile } from "@/features/services/workspace/api/workspaceApi";
const entry = (
  path: string,
  kind: "file" | "folder" = "file",
): RuntimeFile => ({
  path,
  name: path.split("/").pop()!,
  kind,
  bytes: 1,
  revision: "1:1",
  modified: "2026-11-19T00:00:00Z",
  symlink: false,
});
it("moves to a new folder and prevents folder self-moves or duplicate targets", () => {
  expect(planRuntimeTransfer([entry("/a.txt")], "/config")[0].target).toBe(
    "/config/a.txt",
  );
  expect(() =>
    planRuntimeTransfer([entry("/config", "folder")], "/config/sub"),
  ).toThrow();
  expect(() => planRuntimeTransfer([entry("/a.txt")], "/")).toThrow();
  expect(() =>
    planRuntimeTransfer([entry("/a/a.txt"), entry("/b/a.txt")], "/target"),
  ).toThrow();
});
it("reduces selected folder descendants and validates upload paths", () => {
  expect(
    selectedRuntimeRoots([entry("/a", "folder"), entry("/a/sub.txt")]),
  ).toHaveLength(1);
  expect(relativeUploadPath("config/.env")).toBe("config/.env");
  for (const path of ["../secret", "/absolute", "a\\b", "a/../b"])
    expect(() => relativeUploadPath(path)).toThrow();
});
