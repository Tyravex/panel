import {
  workspaceCommand,
  type RuntimeFile,
} from "@/entities/service/api/workspace.api";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { readDroppedFiles } from "../utils/files/drop";
import {
  planRuntimeTransfer,
  RUNTIME_DRAG_TYPE,
  selectedRuntimeRoots,
} from "./runtimeFiles";
import { runtimeUploadTasks } from "./runtimeUploads";
import type { useRuntimeFileQueue } from "./useRuntimeFileQueue";

type MoveRecord = { from: string; to: string; revision: string };
type Options = {
  serviceId: string;
  directory: string;
  canWrite: boolean;
  selected: RuntimeFile[];
  byPath: ReadonlyMap<string, RuntimeFile>;
  queue: ReturnType<typeof useRuntimeFileQueue>;
  clearSelection: () => void;
  setNotice: (message: string) => void;
  report: (reason: unknown) => void;
};

// Reuse the explorer's queue so clipboard, drops and undo share one mutation lock.
export function useRuntimeFileTransfers({
  serviceId,
  directory,
  canWrite,
  selected,
  byPath,
  queue,
  clearSelection,
  setNotice,
  report,
}: Options) {
  const userId = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const { t } = useTranslation();
  const [clipboard, setClipboard] = useScopedState<{
    action: "move" | "copy";
    entries: RuntimeFile[];
  } | null>([serviceId, userId, version], null);
  const [undo, setUndo] = useScopedState<MoveRecord[]>(
    [serviceId, userId, version],
    [],
  );
  const [redo, setRedo] = useScopedState<MoveRecord[]>(
    [serviceId, userId, version],
    [],
  );
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  function recordMove(entry: RuntimeFile, target: string) {
    setUndo((previous) =>
      [
        ...previous,
        { from: entry.path, to: target, revision: entry.revision },
      ].slice(-30),
    );
    setRedo([]);
  }
  async function transfer(
    action: "move" | "copy",
    sources: RuntimeFile[],
    targetDirectory: string,
  ) {
    if (!canWrite) return;
    try {
      const plan = planRuntimeTransfer(
        selectedRuntimeRoots(sources),
        targetDirectory,
      );
      await queue.execute(
        plan.map(({ entry, target }) => ({
          name: `${entry.path} → ${target}`,
          run: () =>
            workspaceCommand(
              serviceId,
              action === "move" ? "files.rename" : "files.copy",
              { path: entry.path, target, expectedRevision: entry.revision },
            ),
          onSuccess: () => {
            if (action === "move") recordMove(entry, target);
          },
        })),
      );
      clearSelection();
    } catch (reason) {
      report(reason);
    }
  }
  function copySelection(action: "move" | "copy") {
    if (!canWrite) return;
    if (queue.busy || !selected.length) return;
    setClipboard({ action, entries: selected });
    setNotice(t("services.filesV2.clipboard", { count: selected.length }));
  }
  async function paste() {
    if (!canWrite) return;
    if (!clipboard || queue.busy) return;
    await transfer(clipboard.action, clipboard.entries, directory);
    if (clipboard.action === "move") setClipboard(null);
  }
  async function undoMove(reverse = false) {
    if (!canWrite) return;
    const stack = reverse ? redo : undo;
    const item = stack[stack.length - 1];
    if (!item || queue.busy) return;
    const from = reverse ? item.from : item.to;
    const target = reverse ? item.to : item.from;
    await queue.execute([
      {
        name: `${from} → ${target}`,
        run: () =>
          workspaceCommand(serviceId, "files.rename", {
            path: from,
            target,
            expectedRevision: item.revision,
          }),
        onSuccess: () => {
          if (reverse) {
            setRedo((previous) => previous.slice(0, -1));
            setUndo((previous) => [...previous, item]);
          } else {
            setUndo((previous) => previous.slice(0, -1));
            setRedo((previous) => [...previous, item]);
          }
        },
      },
    ]);
  }
  async function upload(
    files: File[],
    paths?: string[],
    directories?: string[],
    target = directory,
  ) {
    if (!canWrite) return;
    if (queue.busy) return;
    try {
      await queue.execute(
        runtimeUploadTasks(serviceId, target, files, paths, directories),
      );
    } catch (reason) {
      report(reason);
    }
  }
  const hasDrop = (event: DragEvent) =>
    Array.from(event.dataTransfer.types).some(
      (type) => type === "Files" || type === RUNTIME_DRAG_TYPE,
    );
  function dragOver(path: string, event: DragEvent) {
    if (!canWrite) return;
    if (!hasDrop(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = queue.busy
      ? "none"
      : event.ctrlKey || event.metaKey
        ? "copy"
        : event.dataTransfer.types.includes("Files")
          ? "copy"
          : "move";
    if (!queue.busy) setDropTarget(path);
  }
  async function drop(path: string, event: DragEvent) {
    if (!canWrite) {
      event.preventDefault();
      return;
    }
    if (!hasDrop(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    if (queue.busy) return;
    try {
      if (event.dataTransfer.types.includes(RUNTIME_DRAG_TYPE)) {
        const payload = JSON.parse(
          event.dataTransfer.getData(RUNTIME_DRAG_TYPE),
        );
        if (payload.serviceId !== serviceId || !Array.isArray(payload.paths))
          throw new Error("INVALID_TRANSFER_TARGET");
        const sources = payload.paths.map((path: string) => byPath.get(path));
        if (sources.some((entry: RuntimeFile | undefined) => !entry))
          throw new Error("FILE_REVISION_CHANGED");
        await transfer(
          event.ctrlKey || event.metaKey ? "copy" : "move",
          sources,
          path,
        );
      } else {
        const data = await readDroppedFiles(event.dataTransfer, {
          maxFiles: 1000,
          maxBytes: 200 * 1024 * 1024,
        });
        await upload(data.files, data.paths, data.directories, path);
      }
    } catch (reason) {
      report(reason);
    }
  }
  return {
    clipboard,
    copySelection,
    paste,
    undo,
    redo,
    undoMove,
    transfer,
    recordMove,
    upload,
    dropTarget,
    setDropTarget,
    dragOver,
    drop,
  };
}
