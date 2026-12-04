import { api } from "@/shared/api/client";
import type { ServiceFileWriteResult } from "@shared/types";

export type { ServiceRuntimeSnapshot as RuntimeStatus } from "@shared/types";
export interface RuntimeFile {
  name: string;
  path: string;
  kind: "file" | "folder";
  bytes: number;
  modified: string;
  revision: string;
  symlink: boolean;
}
export interface FileContent {
  contentBase64: string;
  sha256: string;
  revision: string;
}
export interface ServiceBackup {
  id: string;
  createdAt: string;
  bytes: number;
  sha256: string;
  files: number;
  skipped: number;
  safety: boolean;
  scope?: string;
}
const base = (id: string, admin = false) =>
  `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/workspace`;
export async function workspaceCommand<T>(
  id: string,
  operation: string,
  args: Record<string, unknown> = {},
  signal?: AbortSignal,
  admin = false,
): Promise<T> {
  return (
    await api.post<T>(
      `${base(id, admin)}/command`,
      { operation, args },
      {
        signal,
        timeout:
          operation.startsWith("backup.") ||
          ["files.copy", "files.archive", "files.extract"].includes(operation)
            ? 140000
            : 55000,
      },
    )
  ).data;
}
export async function uploadRuntimeFile(
  id: string,
  path: string,
  file: File,
  expectedHash = "",
  onProgress?: (loaded: number, total: number) => void,
) {
  const body = new FormData();
  body.append("file", file);
  body.append("path", path);
  body.append("expectedHash", expectedHash);
  return api.post<ServiceFileWriteResult>(`${base(id)}/upload`, body, {
    timeout: 55000,
    onUploadProgress: (event) =>
      onProgress?.(event.loaded, event.total ?? file.size),
  });
}
export async function downloadRuntimeFile(
  id: string,
  path: string,
  options?: {
    revision?: string;
    onProgress?: (loaded: number, total: number) => void;
  },
) {
  const result = await api.get(`${base(id)}/download`, {
    params: { path, revision: options?.revision },
    responseType: "blob",
    timeout: 300000,
    onDownloadProgress: (event) =>
      options?.onProgress?.(event.loaded, event.total ?? 0),
  });
  saveBlob(result.data, path.split("/").pop() || "file");
}
export function nativeDownloadRuntimeFile(
  id: string,
  path: string,
  revision?: string,
) {
  const anchor = document.createElement("a");
  anchor.href = api.getUri({
    url: `${base(id)}/download`,
    params: { path, revision },
  });
  anchor.download = path.split("/").pop() || "file";
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.click();
}
export async function downloadBackup(id: string, backupId: string) {
  // Cookie-authenticated native downloads stream to disk without a multi-gigabyte JS Blob.
  const anchor = document.createElement("a");
  anchor.href = api.getUri({
    url: `${base(id)}/backup/${encodeURIComponent(backupId)}/download`,
  });
  anchor.download = `${backupId}.tar.gz`;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.click();
}
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function encodeText(content: string) {
  const bytes = new TextEncoder().encode(content);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export function decodeText(content: string) {
  return new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(atob(content), (char) => char.charCodeAt(0)),
  );
}
