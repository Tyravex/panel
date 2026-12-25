import type { ExplorerEntry } from "../../types/files.types";

export const MAX_TEXT_EDITOR_BYTES = 10 * 1024 * 1024;

const EDITABLE_EXTENSIONS = new Set([
  "txt",
  "log",
  "json",
  "yml",
  "yaml",
  "toml",
  "properties",
  "cfg",
  "conf",
  "config",
  "ini",
  "xml",
  "js",
  "ts",
  "jsx",
  "tsx",
  "html",
  "css",
  "scss",
  "md",
  "sh",
  "bat",
  "ps1",
  "py",
  "java",
  "php",
  "sql",
  "env",
]);

export const isEditableFile = (entry: ExplorerEntry): boolean => {
  if (entry.kind !== "file") return false;

  const name = entry.name.toLowerCase();
  const extension = name.split(".").pop() ?? "";

  return (
    EDITABLE_EXTENSIONS.has(extension) ||
    name.startsWith(".env") ||
    name === "dockerfile" ||
    name === ".gitignore"
  );
};

export const isLikelyBinary = (name: string, mime: string): boolean => {
  const extension = name.toLowerCase().split(".").pop() ?? "";
  const binaryExtensions = new Set([
    "zip",
    "rar",
    "7z",
    "tar",
    "gz",
    "jar",
    "war",
    "png",
    "jpg",
    "jpeg",
    "gif",
    "webp",
    "bmp",
    "ico",
    "pdf",
    "mp3",
    "mp4",
    "ogg",
    "wav",
    "mov",
    "webm",
    "exe",
    "dll",
    "so",
    "bin",
    "dat",
    "db",
    "sqlite",
    "woff",
    "woff2",
    "ttf",
    "otf",
    "class",
    "pyc",
    "wasm",
  ]);
  return (
    binaryExtensions.has(extension) ||
    (mime !== "" &&
      !mime.startsWith("text/") &&
      ![
        "application/json",
        "application/xml",
        "application/javascript",
        "application/x-yaml",
      ].includes(mime))
  );
};

export const validateName = (name: string): string | null => {
  if (!name || name === "." || name === "..") {
    return "servers.files.operationMessages.invalidName";
  }

  if (
    name.includes("/") ||
    name.includes("\\") ||
    // eslint-disable-next-line no-control-regex -- Block control bytes in untrusted file paths.
    /[\x00-\x1F\x7F]/.test(name)
  ) {
    return "servers.files.operationMessages.invalidCharacters";
  }

  return null;
};
