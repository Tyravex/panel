import type { RuntimeFile } from "@/features/services/workspace/api/workspaceApi";
import { joinPath } from "../utils/files/paths";
export const RUNTIME_DRAG_TYPE = "application/x-tyravex-runtime-files";
export function validRuntimePath(path: string) {
  return (
    path.startsWith("/") &&
    path.length <= 512 &&
    // eslint-disable-next-line no-control-regex -- Block control bytes in untrusted file paths.
    !/[\\\x00-\x1f]/.test(path) &&
    !path.split("/").some((part) => part === "." || part === "..")
  );
}
export function relativeUploadPath(value: string) {
  if (!value || value.startsWith("/") || !validRuntimePath("/" + value))
    throw new Error("INVALID_SERVICE_PATH");
  return value;
}
export function planRuntimeTransfer(
  entries: RuntimeFile[],
  destination: string,
) {
  if (!validRuntimePath(destination)) throw new Error("INVALID_SERVICE_PATH");
  const seen = new Set<string>();
  return entries.map((entry) => {
    const target = joinPath(destination, entry.name);
    if (
      entry.symlink ||
      target === entry.path ||
      (entry.kind === "folder" && target.startsWith(entry.path + "/")) ||
      seen.has(target)
    )
      throw new Error("INVALID_TRANSFER_TARGET");
    seen.add(target);
    return { entry, target };
  });
}
export function selectedRuntimeRoots(entries: RuntimeFile[]) {
  return entries.filter(
    (entry) =>
      !entries.some(
        (parent) =>
          parent.path !== entry.path &&
          parent.kind === "folder" &&
          entry.path.startsWith(parent.path + "/"),
      ),
  );
}
