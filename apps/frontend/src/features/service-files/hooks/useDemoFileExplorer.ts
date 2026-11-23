import { MENU_WIDTH, MENU_HEIGHT } from "../demo/explorer.constants";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FileOperationError,
  fileOperationMessage,
} from "../utils/files/errors";

import type { UploadTransfer as WidgetUploadTransfer } from "../types/file-transfer.types";
import type { ExplorerOptions } from "../utils/files/explorer";
import { filterExplorerEntries } from "../utils/files/explorer";
import { useDemoFileSystem } from "./useDemoFileSystem";
import { useDemoFileUpload } from "./useDemoFileUpload";
import { useFileKeyboardShortcuts } from "./useFileKeyboardShortcuts";
import { useFileSelection } from "./useFileSelection";

import type {
  ContextMenu,
  DemoEntry,
  FileDialog,
  TransferDialog,
} from "../types/files.types";
import { getParent, isWithin, joinPath } from "../utils/files/paths";
import { isEditableFile, validateName } from "../utils/files/validation";
import { createZip, downloadBlob, extractZip } from "../utils/files/zip";

type Props = {
  isDemoMode: boolean;
  onOpenUploads?: () => void;
  onTransfersChange?: (transfers: WidgetUploadTransfer[]) => void;
};

const MENU_MARGIN = 12;

export function useDemoFileExplorer({
  isDemoMode,
  onOpenUploads,
  onTransfersChange,
}: Props) {
  const { t } = useTranslation();

  const [directory, setDirectory] = useState("/");
  const [search, setSearch] = useState("");
  const [explorer, setExplorer] = useState<
    Omit<ExplorerOptions, "directory" | "query" | "favorites">
  >({
    scope: "current",
    type: "all",
    sort: "name",
    order: "asc",
    showHidden: true,
    favoritesOnly: false,
  });
  const [favorites, setFavorites] = useState<string[]>([]);
  const updateExplorer = (patch: Partial<ExplorerOptions>) => {
    setExplorer((previous) => ({ ...previous, ...patch }));
    setSelectedPaths([]);
    setSelectedPath(null);
    setSelectionAnchor(null);
  };
  const resetExplorer = () => {
    setSearch("");
    updateExplorer({
      scope: "current",
      type: "all",
      sort: "name",
      order: "asc",
      showHidden: true,
      favoritesOnly: false,
    });
  };
  const toggleFavorite = (path: string) =>
    setFavorites((previous) =>
      previous.includes(path)
        ? previous.filter((item) => item !== path)
        : [...previous, path],
    );
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [bulkDeletePaths, setBulkDeletePaths] = useState<string[]>([]);
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const [editingPath, setEditingPath] = useState<string | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);

  const {
    demoEntries,
    demoEntriesRef,
    fileContents,
    binaryFiles,
    createEntry,
    renameEntry,
    transferEntries,
    removeEntries,
    saveContent,
    appendUploads,
    undo,
    redo,
    canUndo,
    canRedo,
    historyItems,
  } = useDemoFileSystem();
  const [dialog, setDialog] = useState<FileDialog | null>(null);
  const [dialogName, setDialogName] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DemoEntry | null>(null);
  const [transferDialog, setTransferDialog] = useState<TransferDialog | null>(
    null,
  );
  const [transferDestination, setTransferDestination] = useState("/");
  const [transferError, setTransferError] = useState("");

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const {
    uploadError,
    setUploadError,
    uploadSuccess,
    setUploadSuccess,
    isDraggingFiles,
    setIsDraggingFiles,
    uploadFiles,
    uploadDroppedItems,
  } = useDemoFileUpload({
    isDemoMode,
    directory,
    demoEntriesRef,
    appendUploads,
    onOpenUploads,
    onTransfersChange,
    onUploaded: (lastPath) => {
      setSearch("");
      setSelectedPath(lastPath);
    },
  });
  const menuRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [clipboard, setClipboard] = useState<{
    paths: string[];
    action: "move" | "copy";
  } | null>(null);
  const [clipboardError, setClipboardError] = useState("");
  const [zipBusy, setZipBusy] = useState(false);
  const [zipError, setZipError] = useState("");
  const [zipSuccess, setZipSuccess] = useState("");

  const allEntries = isDemoMode ? demoEntries : [];

  const entries = useMemo(
    () =>
      isDemoMode
        ? filterExplorerEntries(demoEntries, {
            ...explorer,
            directory,
            query: search,
            favorites,
          })
        : [],
    [demoEntries, directory, isDemoMode, search, explorer, favorites],
  );

  const selected = allEntries.find((entry) => entry.path === selectedPath);
  const editingEntry = allEntries.find((entry) => entry.path === editingPath);
  const previewEntry = allEntries.find((entry) => entry.path === previewPath);
  const menuEntry = allEntries.find(
    (entry) => entry.path === contextMenu?.path,
  );

  const navigate = (path: string) => {
    setDirectory(path);
    setSelectedPath(null);
    setSelectedPaths([]);
    setSelectionAnchor(null);
    setContextMenu(null);
    setEditingPath(null);
    setSearch("");
  };

  const {
    selectedPaths,
    setSelectedPaths,
    setSelectionAnchor,
    selectEntry,
    selectedRoots,
  } = useFileSelection(entries);

  const openBulkTransfer = (action: "move" | "copy") => {
    if (!isDemoMode || selectedRoots.length === 0) return;
    setTransferDialog({
      action,
      sourcePath: selectedRoots[0],
      sourcePaths: [...selectedRoots],
    });
    setTransferDestination(directory);
    setTransferError("");
    setContextMenu(null);
  };

  const openEditor = (entry: DemoEntry) => {
    if (!isDemoMode || !isEditableFile(entry) || binaryFiles[entry.path])
      return;

    setEditingPath(entry.path);
    setSelectedPath(entry.path);
    setContextMenu(null);
  };

  const openContextMenu = (
    entry: DemoEntry,
    clientX: number,
    clientY: number,
  ) => {
    const x = Math.max(
      MENU_MARGIN,
      Math.min(clientX, window.innerWidth - MENU_WIDTH - MENU_MARGIN),
    );

    const y = Math.max(
      MENU_MARGIN,
      Math.min(clientY, window.innerHeight - MENU_HEIGHT - MENU_MARGIN),
    );

    if (!selectedPaths.includes(entry.path)) {
      setSelectedPaths([entry.path]);
      setSelectionAnchor(entry.path);
    }
    setSelectedPath(entry.path);
    setContextMenu({ path: entry.path, x, y });
  };

  const openDialog = (action: FileDialog["action"], path?: string) => {
    if (!isDemoMode) return;

    const entry = path
      ? demoEntries.find((item) => item.path === path)
      : undefined;

    setDialog({ action, path });
    setDialogName(action === "rename" ? (entry?.name ?? "") : "");
    setDialogError("");
    setContextMenu(null);
  };

  const submitDialog = () => {
    if (!isDemoMode || !dialog) return;

    const name = dialogName.trim();
    const nameErrorKey = validateName(name);
    const error = nameErrorKey ? t(nameErrorKey) : null;

    if (error) {
      setDialogError(error);
      return;
    }

    if (dialog.action === "rename") {
      const original = demoEntries.find((entry) => entry.path === dialog.path);

      if (!original) {
        setDialog(null);
        return;
      }

      const nextPath = joinPath(getParent(original.path), name);

      if (nextPath === original.path) {
        setDialog(null);
        return;
      }

      if (demoEntries.some((entry) => entry.path === nextPath)) {
        setDialogError(t("servers.files.panelUi.errors.nameExists"));
        return;
      }

      renameEntry(original.path, nextPath, name);

      setSelectedPath((previous) =>
        previous && isWithin(previous, original.path)
          ? nextPath + previous.slice(original.path.length)
          : previous,
      );

      setEditingPath((previous) =>
        previous && isWithin(previous, original.path)
          ? nextPath + previous.slice(original.path.length)
          : previous,
      );

      setDirectory((previous) =>
        isWithin(previous, original.path)
          ? nextPath + previous.slice(original.path.length)
          : previous,
      );
    } else {
      const kind = dialog.action === "new-folder" ? "folder" : "file";

      const path = joinPath(directory, name);

      if (demoEntries.some((entry) => entry.path === path)) {
        setDialogError(t("servers.files.panelUi.errors.nameExists"));
        return;
      }

      createEntry(path, name, kind);
      setSelectedPath(path);
      setSearch("");
    }

    setDialog(null);
    setDialogName("");
    setDialogError("");
  };

  const openTransferDialog = (
    action: TransferDialog["action"],
    entry: DemoEntry,
  ) => {
    if (!isDemoMode) return;

    setTransferDialog({ action, sourcePath: entry.path });
    setTransferDestination(getParent(entry.path));
    setTransferError("");
    setContextMenu(null);
  };

  const submitTransfer = () => {
    if (!isDemoMode || !transferDialog) return;
    const paths = transferDialog.sourcePaths ?? [transferDialog.sourcePath];
    const sources = paths.map((path) =>
      demoEntries.find((entry) => entry.path === path),
    );
    if (sources.some((entry) => !entry)) {
      setTransferError(t("servers.files.panelUi.errors.selectedMissing"));
      return;
    }
    const roots = sources.filter((entry): entry is DemoEntry => Boolean(entry));
    const destination = transferDestination;
    if (
      destination !== "/" &&
      !demoEntries.some(
        (entry) => entry.path === destination && entry.kind === "folder",
      )
    ) {
      setTransferError(t("servers.files.panelUi.errors.destinationMissing"));
      return;
    }
    if (
      roots.some(
        (source) =>
          source.kind === "folder" && isWithin(destination, source.path),
      )
    ) {
      setTransferError(t("servers.files.panelUi.errors.folderIntoSelf"));
      return;
    }
    if (roots.some((source) => getParent(source.path) === destination)) {
      setTransferError(
        t("servers.files.panelUi.errors.differentDestinationAll"),
      );
      return;
    }
    if (
      roots.some((source) =>
        demoEntries.some(
          (entry) => entry.path === joinPath(destination, source.name),
        ),
      )
    ) {
      setTransferError(t("servers.files.panelUi.errors.destinationNameExists"));
      return;
    }
    const mapping = roots.map((source) => ({
      oldPath: source.path,
      newPath: joinPath(destination, source.name),
    }));
    const remap = (path: string): string => {
      const match = mapping.find((item) => isWithin(path, item.oldPath));
      return match ? match.newPath + path.slice(match.oldPath.length) : path;
    };
    transferEntries(mapping, transferDialog.action);
    if (transferDialog.action === "move") {
      setEditingPath((previous) => (previous ? remap(previous) : previous));
    }
    setSelectedPaths(mapping.map((item) => item.newPath));
    setSelectedPath(mapping[0]?.newPath ?? null);
    setSelectionAnchor(mapping[0]?.newPath ?? null);
    setSearch("");
    setTransferDialog(null);
    setTransferError("");
    setDirectory(destination);
  };

  const copySelection = (action: "move" | "copy") => {
    if (selectedRoots.length === 0) return;
    setClipboard({ paths: [...selectedRoots], action });
    setClipboardError("");
    setContextMenu(null);
  };

  const pasteSelection = () => {
    if (!clipboard || !isDemoMode) return;
    const roots = clipboard.paths.map((path) =>
      demoEntriesRef.current.find((entry) => entry.path === path),
    );
    if (roots.some((entry) => !entry)) {
      setClipboardError(t("servers.files.panelUi.errors.clipboardMissing"));
      setClipboard(null);
      return;
    }
    const sources = roots.filter((entry): entry is DemoEntry => Boolean(entry));
    if (
      sources.some(
        (entry) => entry.kind === "folder" && isWithin(directory, entry.path),
      )
    ) {
      setClipboardError(t("servers.files.panelUi.errors.pasteIntoSelf"));
      return;
    }
    if (sources.some((entry) => getParent(entry.path) === directory)) {
      setClipboardError(t("servers.files.panelUi.errors.differentDestination"));
      return;
    }
    const mapping = sources.map((entry) => ({
      oldPath: entry.path,
      newPath: joinPath(directory, entry.name),
    }));
    if (
      mapping.some(({ newPath }) =>
        demoEntriesRef.current.some((entry) => entry.path === newPath),
      )
    ) {
      setClipboardError(
        t("servers.files.panelUi.errors.destinationNameExists"),
      );
      return;
    }
    transferEntries(mapping, clipboard.action);
    if (clipboard.action === "move") {
      setEditingPath((previous) => {
        if (!previous) return previous;
        const match = mapping.find(({ oldPath }) =>
          isWithin(previous, oldPath),
        );
        return match
          ? match.newPath + previous.slice(match.oldPath.length)
          : previous;
      });
      setClipboard(null);
    }
    const paths = mapping.map(({ newPath }) => newPath);
    setSelectedPaths(paths);
    setSelectedPath(paths[0] ?? null);
    setSelectionAnchor(paths[0] ?? null);
    setSearch("");
    setClipboardError("");
  };

  useFileKeyboardShortcuts(panelRef, isDemoMode && !editingEntry, {
    selectAll: () => {
      const paths = entries.map((entry) => entry.path);
      setSelectedPaths(paths);
      setSelectedPath(paths[0] ?? null);
      setSelectionAnchor(paths[0] ?? null);
    },
    copy: () => copySelection("copy"),
    cut: () => copySelection("move"),
    paste: pasteSelection,
    remove: () => {
      if (selectedRoots.length === 0) return;
      setDeleteTarget(null);
      setBulkDeletePaths([...selectedRoots]);
      setContextMenu(null);
    },
    rename: () => {
      if (selectedRoots.length !== 1) return;
      openDialog("rename", selectedRoots[0]);
    },
  });

  const archiveSelection = async (downloadOnly: boolean) => {
    if (!isDemoMode || zipBusy || selectedRoots.length === 0) return;
    setZipBusy(true);
    setZipError("");
    setZipSuccess("");
    try {
      const archive = await createZip(selectedRoots, {
        entries: demoEntriesRef.current,
        texts: fileContents,
        binaries: binaryFiles,
      });
      const baseName =
        selectedRoots.length === 1
          ? selectedRoots[0].split("/").pop() || "archive"
          : "selection";
      const filename = `${baseName.replace(/\.zip$/i, "")}.zip`;
      if (downloadOnly) {
        downloadBlob(archive, filename);
      } else {
        const path = joinPath(directory, filename);
        if (demoEntriesRef.current.some((entry) => entry.path === path)) {
          throw new FileOperationError(
            "servers.files.panelUi.errors.zipNameExists",
          );
        }
        appendUploads(
          [
            {
              path,
              name: filename,
              kind: "file",
              modified: new Date().toLocaleString("en-GB"),
              size: `${(archive.size / 1024).toFixed(1)} KB`,
            },
          ],
          {},
          { [path]: archive },
        );
        setSelectedPath(path);
        setSearch("");
      }
      setZipSuccess(
        downloadOnly
          ? t("servers.files.panelUi.zip.downloaded")
          : t("servers.files.panelUi.zip.created"),
      );
    } catch (error) {
      setZipError(
        fileOperationMessage(
          error,
          t,
          "servers.files.panelUi.zip.operationFailed",
        ),
      );
    } finally {
      setZipBusy(false);
    }
  };

  const extractSelection = async () => {
    if (!isDemoMode || zipBusy || selectedRoots.length !== 1) return;
    const entry = demoEntriesRef.current.find(
      (item) => item.path === selectedRoots[0],
    );
    if (
      !entry ||
      entry.kind !== "file" ||
      !entry.name.toLowerCase().endsWith(".zip")
    )
      return;
    setZipBusy(true);
    setZipError("");
    setZipSuccess("");
    try {
      const blob =
        binaryFiles[entry.path] ??
        (Object.prototype.hasOwnProperty.call(fileContents, entry.path)
          ? new Blob([fileContents[entry.path]])
          : null);
      if (!blob)
        throw new FileOperationError(
          "servers.files.panelUi.zip.contentMissing",
        );
      const extracted = await extractZip(
        blob,
        directory,
        demoEntriesRef.current,
      );
      if (extracted.entries.length === 0)
        throw new FileOperationError("servers.files.panelUi.zip.empty");
      appendUploads(extracted.entries, extracted.texts, extracted.binaries);
      setZipSuccess(
        t("servers.files.panelUi.zip.extracted", {
          count: extracted.entries.length,
        }),
      );
      setSearch("");
    } catch (error) {
      setZipError(
        fileOperationMessage(
          error,
          t,
          "servers.files.panelUi.zip.extractionFailed",
        ),
      );
    } finally {
      setZipBusy(false);
    }
  };

  const restoreHistory = (action: "undo" | "redo") => {
    const changed = action === "undo" ? undo() : redo();
    if (!changed) return;
    // Paths may change when an earlier operation is restored.
    setEditingPath(null);
    setPreviewPath(null);
    setSelectedPath(null);
    setSelectedPaths([]);
    setSelectionAnchor(null);
    setContextMenu(null);
    setClipboard(null);
    setSearch("");
    setDirectory("/");
    setDialog(null);
    setDeleteTarget(null);
    setBulkDeletePaths([]);
    setTransferDialog(null);
    setZipError("");
    setZipSuccess("");
  };

  const canDownload = (entry: DemoEntry): boolean =>
    isDemoMode && entry.kind === "file";

  const downloadEntry = (entry: DemoEntry) => {
    if (!canDownload(entry)) return;

    const hasText = Object.prototype.hasOwnProperty.call(
      fileContents,
      entry.path,
    );
    const hasBinary = Object.prototype.hasOwnProperty.call(
      binaryFiles,
      entry.path,
    );
    const blob = hasBinary
      ? binaryFiles[entry.path]
      : new Blob(
          [
            hasText
              ? fileContents[entry.path]
              : `Demo placeholder for ${entry.path}\nOriginal file contents are not available in demo mode.\n`,
          ],
          { type: "text/plain;charset=utf-8" },
        );
    downloadBlob(
      blob,
      hasBinary || hasText ? entry.name : `${entry.name}.demo-placeholder.txt`,
    );
    setContextMenu(null);
  };

  const openPreview = (entry: DemoEntry) => {
    if (!isDemoMode || entry.kind !== "file") return;
    setPreviewPath(entry.path);
    setContextMenu(null);
  };

  const deleteEntry = (entry: DemoEntry) => {
    if (!isDemoMode) return;

    setBulkDeletePaths([]);
    setDeleteTarget(entry);
    setContextMenu(null);
  };

  const confirmDelete = () => {
    if (!isDemoMode || (!deleteTarget && bulkDeletePaths.length === 0)) return;

    const paths = bulkDeletePaths.length
      ? bulkDeletePaths
      : deleteTarget
        ? [deleteTarget.path]
        : [];
    const shouldDelete = (path: string) =>
      paths.some((root) => isWithin(path, root));

    removeEntries(paths);

    if (selectedPath && shouldDelete(selectedPath)) {
      setSelectedPath(null);
    }

    if (editingPath && shouldDelete(editingPath)) {
      setEditingPath(null);
    }

    if (shouldDelete(directory)) {
      navigate(getParent(paths[0]));
    }

    setSelectedPaths((previous) =>
      previous.filter((path) => !shouldDelete(path)),
    );
    setBulkDeletePaths([]);
    setDeleteTarget(null);
    setContextMenu(null);
  };

  const saveFileContent = (path: string, content: string) => {
    if (!isDemoMode) return;

    saveContent(path, content);
  };

  useEffect(() => {
    if (!contextMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      // Right-click must not dismiss a menu that is being opened.
      if (event.button === 2) return;

      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setContextMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContextMenu(null);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [contextMenu]);

  return {
    editingEntry,
    binaryFiles,
    fileContents,
    saveFileContent,
    setEditingPath,
    panelRef,
    t,
    setIsDraggingFiles,
    uploadDroppedItems,
    isDraggingFiles,
    directory,
    clipboardError,
    setClipboardError,
    clipboard,
    pasteSelection,
    setClipboard,
    zipError,
    setZipError,
    zipSuccess,
    uploadSuccess,
    setUploadSuccess,
    uploadError,
    setUploadError,
    uploadInputRef,
    uploadFiles,
    folderInputRef,
    openDialog,
    setSearch,
    setSelectedPath,
    setContextMenu,
    search,
    navigate,
    explorer,
    favorites,
    updateExplorer,
    entries,
    resetExplorer,
    selectedPaths,
    openBulkTransfer,
    setDeleteTarget,
    setBulkDeletePaths,
    selectedRoots,
    setSelectedPaths,
    setSelectionAnchor,
    zipBusy,
    archiveSelection,
    demoEntries,
    extractSelection,
    openContextMenu,
    openEditor,
    selectEntry,
    toggleFavorite,
    contextMenu,
    selected,
    openPreview,
    canDownload,
    downloadEntry,
    deleteEntry,
    historyItems,
    canUndo,
    canRedo,
    restoreHistory,
    menuEntry,
    menuRef,
    openTransferDialog,
    previewEntry,
    setPreviewPath,
    dialog,
    dialogName,
    dialogError,
    deleteTarget,
    bulkDeletePaths,
    transferDialog,
    transferDestination,
    transferError,
    setDialog,
    setDialogName,
    setDialogError,
    submitDialog,
    confirmDelete,
    setTransferDialog,
    setTransferDestination,
    setTransferError,
    submitTransfer,
  };
}
