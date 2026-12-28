import {
  uploadRuntimeFile,
  workspaceCommand,
} from "@/entities/service/api/workspace.api";
import type { RuntimeFileTask } from "./useRuntimeFileQueue";
import { joinPath, getParent } from "../utils/files/paths";
import { relativeUploadPath } from "./runtimeFiles";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { useAuthStore } from "@/shared/session/model/auth.store";
export function runtimeUploadTasks(
  serviceId: string,
  directory: string,
  files: File[],
  paths?: string[],
  directories: string[] = [],
): RuntimeFileTask[] {
  if (
    files.length + directories.length > 1000 ||
    files.reduce((sum, file) => sum + file.size, 0) > 200 * 1024 * 1024
  )
    throw new Error("FILE_TRANSFER_LIMIT");
  const prepared = files.map((file, index) => {
    if (file.size > 8 * 1024 * 1024) throw new Error("FILE_TOO_LARGE");
    return {
      file,
      path: joinPath(
        directory,
        relativeUploadPath(
          paths?.[index] || file.webkitRelativePath || file.name,
        ),
      ),
    };
  });
  const targets = new Set<string>();
  for (const item of prepared) {
    if (targets.has(item.path)) throw new Error("FILE_ALREADY_EXISTS");
    targets.add(item.path);
  }
  const known = new Set<string>([directory]);
  const actor = useAuthStore.getState();
  const current = () => {
    const now = useAuthStore.getState();
    if (
      now.user?.id !== actor.user?.id ||
      now.sessionVersion !== actor.sessionVersion
    )
      throw new Error("FILE_TRANSFER_SESSION_CHANGED");
  };
  async function ensureFolder(path: string): Promise<void> {
    current();
    if (known.has(path) || path === "/") return;
    await ensureFolder(getParent(path));
    current();
    try {
      await workspaceCommand(serviceId, "files.mkdir", { path });
    } catch (error) {
      if (getApiErrorMessage(error) !== "FILE_ALREADY_EXISTS") throw error;
      current();
      await workspaceCommand(serviceId, "files.list", { path });
    }
    known.add(path);
  }
  return [
    ...directories.map((relative) => {
      const path = joinPath(directory, relativeUploadPath(relative));
      return { name: path, run: async () => ensureFolder(path) };
    }),
    ...prepared.map(({ file, path }) => ({
      name: path,
      network: true,
      run: async (progress: (loaded: number, total: number) => void) => {
        await ensureFolder(getParent(path));
        current();
        await uploadRuntimeFile(serviceId, path, file, "", progress);
      },
    })),
  ];
}
