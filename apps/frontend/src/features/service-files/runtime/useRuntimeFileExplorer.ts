import {
  downloadRuntimeFile,
  nativeDownloadRuntimeFile,
  workspaceCommand,
  type FileContent,
  type RuntimeFile,
} from "@/entities/service/api/workspace.api";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { useServicePermission } from "@/entities/service/model/ServiceAccessContext";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useFileKeyboardShortcuts } from "../hooks/useFileKeyboardShortcuts";
import { useFileSelection } from "../hooks/useFileSelection";
import {
  filterExplorerEntries,
  type ExplorerOptions,
} from "../utils/files/explorer";
import { formatBytes } from "../utils/files/format";
import { getParent, joinPath } from "../utils/files/paths";
import { type RuntimeDialog } from "./RuntimeFileDialog";
import { selectedRuntimeRoots } from "./runtimeFiles";
import { type RuntimeAction } from "./RuntimeFilesTable";
import { useRuntimeFileQueue } from "./useRuntimeFileQueue";
import { useRuntimeFileTransfers } from "./useRuntimeFileTransfers";

const initialFilters = {
  scope: "current",
  type: "all",
  sort: "name",
  order: "asc",
  showHidden: true,
  favoritesOnly: false,
} as const;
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
  const [notice, setNotice] = useState("");
  const [context, setContext] = useScopedState<{
    entry: RuntimeFile;
    x: number;
    y: number;
  } | null>([serviceId, userId, version], null);
  const [preview, setPreview] = useScopedState<{
    entry: RuntimeFile;
    binary?: Blob;
  } | null>([serviceId, userId, version], null);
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
  const {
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
  } = useRuntimeFileTransfers({
    serviceId,
    directory,
    canWrite,
    selected,
    byPath,
    queue,
    clearSelection: () => selection.setSelectedPaths([]),
    setNotice,
    report,
  });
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
