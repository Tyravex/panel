import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useAuthStore } from "@/app/store/auth.store";
import { useServicePermission } from "@/features/services/access/ServiceAccessContext";
import {
  downloadRuntimeFile,
  nativeDownloadRuntimeFile,
  workspaceCommand,
  type FileContent,
  type RuntimeFile,
} from "@/features/services/workspace/api/workspaceApi";
import { workspaceError } from "@/features/services/workspace/lib/workspaceError";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useFileKeyboardShortcuts } from "../hooks/useFileKeyboardShortcuts";
import { useFileSelection } from "../hooks/useFileSelection";
import { readDroppedFiles } from "../utils/files/drop";
import {
  filterExplorerEntries,
  type ExplorerOptions,
} from "../utils/files/explorer";
import { formatBytes } from "../utils/files/format";
import { getParent, joinPath } from "../utils/files/paths";
import { type RuntimeDialog } from "./RuntimeFileDialog";
import {
  planRuntimeTransfer,
  RUNTIME_DRAG_TYPE,
  selectedRuntimeRoots,
} from "./runtimeFiles";
import { type RuntimeAction } from "./RuntimeFilesTable";
import { runtimeUploadTasks } from "./runtimeUploads";
import { useRuntimeFileQueue } from "./useRuntimeFileQueue";

const initialFilters = {
  scope: "current",
  type: "all",
  sort: "name",
  order: "asc",
  showHidden: true,
  favoritesOnly: false,
} as const;
type MoveRecord = { from: string; to: string; revision: string };
export function useRuntimeFileExplorer(serviceId: string) {
  const canWrite = useServicePermission("service:files:write");
  const userId = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const { t } = useTranslation();
  const tr = (key: string) => t(`services.live.${key}`);
  const v = (key: string) => t(`services.filesV2.${key}`);
  const navigate = useNavigate();
  const [directory, setDirectory] = useScopedState(
    [serviceId, userId, version],
    "/",
  );
  const [search, setSearch] = useScopedState([serviceId, userId, version], "");
  const [filters, setFilters] = useState<
    Omit<ExplorerOptions, "directory" | "query" | "favorites">
  >({ ...initialFilters });
  const [favorites, setFavorites] = useState<string[]>([]);
  const [dialog, setDialog] = useState<RuntimeDialog | null>(null);
  const [name, setName] = useState("");
  const [destination, setDestination] = useState("/");
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [clipboard, setClipboard] = useScopedState<{
    action: "move" | "copy";
    entries: RuntimeFile[];
  } | null>([serviceId, userId, version], null);
  const [context, setContext] = useScopedState<{
    entry: RuntimeFile;
    x: number;
    y: number;
  } | null>([serviceId, userId, version], null);
  const [preview, setPreview] = useScopedState<{
    entry: RuntimeFile;
    binary?: Blob;
  } | null>([serviceId, userId, version], null);
  const [undo, setUndo] = useScopedState<MoveRecord[]>(
    [serviceId, userId, version],
    [],
  );
  const [redo, setRedo] = useScopedState<MoveRecord[]>(
    [serviceId, userId, version],
    [],
  );
  const container = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const queue = useRuntimeFileQueue(serviceId);
  const path = filters.scope === "all" ? "/" : directory;
  const operation = filters.scope === "current" ? "files.list" : "files.tree";
  const query = useQuery({
    queryKey: ["runtime-files", serviceId, path, operation, userId, version],
    queryFn: ({ signal }) =>
      workspaceCommand<{ entries: RuntimeFile[] }>(
        serviceId,
        operation,
        { path },
        signal,
      ),
    retry: false,
  });
  const raw = query.data?.entries ?? [];
  const options = { ...filters, directory, query: search, favorites };
  const byPath = new Map(raw.map((entry) => [entry.path, entry]));
  const entries = filterExplorerEntries(
    raw.map((entry) => ({ ...entry, size: formatBytes(entry.bytes) })),
    options,
  ).map((entry) => byPath.get(entry.path)!);
  const selection = useFileSelection(entries);

  const selected = selectedRuntimeRoots(
    selection.selectedPaths
      .map((path) => byPath.get(path))
      .filter((entry): entry is RuntimeFile => !!entry),
  );
  useEffect(() => {
    folderInput.current?.setAttribute("webkitdirectory", "");
  }, []);

  useEffect(() => {
    if (!context) return;
    const pointer = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setContext(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContext(null);
    };
    window.addEventListener("pointerdown", pointer);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", pointer);
      window.removeEventListener("keydown", key);
    };
  }, [context, setContext]);
  function go(path: string) {
    if (queue.busy) return;
    setDirectory(path);
    setSearch("");
    selection.setSelectedPaths([]);
    setContext(null);
    queue.setError("");
  }
  function report(reason: unknown) {
    queue.setError(workspaceError(reason, t));
  }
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
      selection.setSelectedPaths([]);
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
  function open(action: RuntimeAction, sources = selected) {
    if (!canWrite && !["download", "preview", "details"].includes(action))
      return;
    if (queue.busy || !sources.length) return;
    setContext(null);
    queue.setError("");
    const roots = selectedRuntimeRoots(sources);
    const entry = roots[0];
    if (action === "download") {
      const files = roots.filter(
        (entry) => entry.kind === "file" && !entry.symlink,
      );
      for (const entry of files.filter(
        (entry) => entry.bytes > 200 * 1024 * 1024,
      )) {
        nativeDownloadRuntimeFile(serviceId, entry.path, entry.revision);
        setNotice(v("nativeDownload"));
      }
      void queue.execute(
        files
          .filter((entry) => entry.bytes <= 200 * 1024 * 1024)
          .map((entry) => ({
            name: entry.path,
            network: true,
            run: (progress) =>
              downloadRuntimeFile(serviceId, entry.path, {
                revision: entry.revision,
                onProgress: progress,
              }),
          })),
      );
      return;
    }
    if (action === "preview") {
      if (entry.bytes > 8 * 1024 * 1024) {
        setPreview({ entry });
        return;
      }
      void queue.execute([
        {
          name: entry.path,
          run: () =>
            workspaceCommand<FileContent>(serviceId, "files.read", {
              path: entry.path,
            }),
          onSuccess: (result) => {
            const content = result as FileContent;
            if (content.revision !== entry.revision)
              throw new Error("FILE_REVISION_CHANGED");
            setPreview({
              entry,
              binary: new Blob([
                Uint8Array.from(atob(content.contentBase64), (char) =>
                  char.charCodeAt(0),
                ),
              ]),
            });
          },
        },
      ]);
      return;
    }
    if (
      action === "extract" &&
      (roots.length !== 1 || entry.kind !== "file" || entry.symlink)
    ) {
      queue.setError(v("chooseZip"));
      return;
    }
    if (
      ["copy", "move", "archive", "extract", "rename"].includes(action) &&
      roots.some((entry) => entry.symlink)
    ) {
      queue.setError(v("symlinkBlocked"));
      return;
    }
    setName(
      action === "rename"
        ? entry.name
        : action === "archive"
          ? "archive.zip"
          : action === "extract"
            ? entry.name.replace(/\.zip$/i, "") || "extracted"
            : "",
    );
    setDestination(directory);
    setDialog({ kind: action, entries: roots });
  }
  async function submit() {
    if (!canWrite && dialog?.kind !== "details") return;
    if (!dialog) return;
    if (dialog.kind === "details") {
      setDialog(null);
      return;
    }
    if (dialog.kind === "move" || dialog.kind === "copy") {
      const action = dialog.kind;
      const sources = dialog.entries;
      setDialog(null);
      await transfer(action, sources, destination);
      return;
    }
    if (
      dialog.kind !== "remove" &&
      (!name.trim() ||
        // eslint-disable-next-line no-control-regex -- Control characters are invalid in file names.
        /[\\/\x00-\x1f]/.test(name) ||
        name === "." ||
        name === "..")
    ) {
      queue.setError(tr("invalidName"));
      return;
    }
    const active = dialog;
    const entry = active.entries[0];
    const target = joinPath(
      active.kind === "rename" || active.kind === "extract"
        ? getParent(entry.path)
        : directory,
      name.trim(),
    );
    setDialog(null);
    if (active.kind === "remove") {
      await queue.execute(
        active.entries.map((entry) => ({
          name: entry.path,
          run: () =>
            workspaceCommand(serviceId, "files.remove", {
              path: entry.path,
              expectedRevision: entry.revision,
            }),
        })),
      );
      selection.setSelectedPaths([]);
      return;
    }
    const args =
      active.kind === "file"
        ? { path: target, expectedHash: "", contentBase64: "" }
        : active.kind === "folder"
          ? { path: target }
          : active.kind === "archive"
            ? {
                path: directory,
                target: target.toLowerCase().endsWith(".zip")
                  ? target
                  : `${target}.zip`,
                entries: active.entries.map((entry) => ({
                  path: entry.path,
                  expectedRevision: entry.revision,
                })),
              }
            : { path: entry.path, target, expectedRevision: entry.revision };
    const op =
      active.kind === "file"
        ? "files.write"
        : active.kind === "folder"
          ? "files.mkdir"
          : active.kind === "archive"
            ? "files.archive"
            : active.kind === "extract"
              ? "files.extract"
              : "files.rename";
    await queue.execute([
      {
        name: target,
        run: async (progress) => {
          const result = await workspaceCommand(serviceId, op, args);
          if (active.kind === "archive" && active.downloadAfter) {
            const archivePath = String(args.target);
            const listing = await workspaceCommand<{ entries: RuntimeFile[] }>(
              serviceId,
              "files.list",
              { path: getParent(archivePath) },
            );
            const created = listing.entries.find(
              (file) => file.path === archivePath,
            );
            if (!created) throw new Error("FILE_NOT_FOUND");
            if (created.bytes > 200 * 1024 * 1024) {
              nativeDownloadRuntimeFile(
                serviceId,
                created.path,
                created.revision,
              );
            } else
              await downloadRuntimeFile(serviceId, archivePath, {
                revision: created.revision,
                onProgress: progress,
              });
          }
          return result;
        },
        onSuccess: () => {
          if (active.kind === "rename") recordMove(entry, target);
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
  useFileKeyboardShortcuts(container, !queue.busy, {
    selectAll: () =>
      selection.setSelectedPaths(entries.map((entry) => entry.path)),
    copy: () => copySelection("copy"),
    cut: () => copySelection("move"),
    paste: () => {
      void paste();
    },
    remove: () => open("remove"),
    rename: () => {
      if (selected.length === 1) open("rename");
    },
  });
  const button =
    "inline-flex items-center gap-2 rounded-xl border border-border-subtle px-3 py-2 text-sm hover:bg-primary/10 disabled:opacity-40";

  return {
    initialFilters,
    container,
    dropTarget,
    directory,
    dragOver,
    drop,
    setDropTarget,
    tr,
    button,
    queue,
    setName,
    setDialog,
    entries,
    input,
    folderInput,
    v,
    query,
    go,
    path,
    search,
    setSearch,
    selection,
    clipboard,
    paste,
    undo,
    undoMove,
    redo,
    options,
    setFilters,
    selected,
    open,
    name,
    notice,
    t,
    favorites,
    setFavorites,
    setContext,
    upload,
    dialog,
    destination,
    raw,
    setDestination,
    submit,
    context,
    menu,
    navigate,
    preview,
    setPreview,
  };
}
