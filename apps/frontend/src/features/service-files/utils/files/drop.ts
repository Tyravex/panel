/** Read dropped files and nested folders using the browser entry API. */
export async function readDroppedFiles(
  dataTransfer: DataTransfer,
  limits?: { maxFiles: number; maxBytes: number },
): Promise<{ files: File[]; paths?: string[]; directories?: string[] }> {
  type Entry = {
    isFile: boolean;
    isDirectory: boolean;
    name: string;
    file?: (
      success: (file: File) => void,
      error?: (error: DOMException) => void,
    ) => void;
    createReader?: () => {
      readEntries: (
        success: (entries: Entry[]) => void,
        error?: (error: DOMException) => void,
      ) => void;
    };
  };
  const items = Array.from(dataTransfer.items ?? []);
  const validateDrop = (files: File[]) => {
    // Windows compressed-folder drags may expose empty virtual download placeholders.
    if (
      files.some(
        (file) => file.size === 0 && /^download(?: \(\d+\))?$/i.test(file.name),
      )
    )
      throw new Error("VIRTUAL_FILES_DROP_UNSUPPORTED");
    return files;
  };
  const roots: Entry[] = items
    .map(
      (item): Entry | null =>
        (item.webkitGetAsEntry?.() ?? null) as Entry | null,
    )
    .filter((entry): entry is Entry => entry !== null);
  if (!roots.length) {
    const files = validateDrop(Array.from(dataTransfer.files));
    if (!files.length) throw new Error("VIRTUAL_FILES_DROP_UNSUPPORTED");
    return { files };
  }
  const files: File[] = [];
  const paths: string[] = [];
  const directories: string[] = [];
  let bytes = 0;
  const visit = async (entry: Entry, prefix: string): Promise<void> => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (path.length > 512 || path.split("/").length > 32)
      throw new Error("INVALID_SERVICE_PATH");
    if (entry.isFile && entry.file) {
      const file = await new Promise<File>((resolve, reject) =>
        entry.file!(resolve, reject),
      );
      files.push(file);
      bytes += file.size;
      if (
        limits &&
        (files.length + directories.length > limits.maxFiles ||
          bytes > limits.maxBytes)
      )
        throw new Error("FILE_TRANSFER_LIMIT");
      paths.push(path);
    } else if (entry.isDirectory && entry.createReader) {
      directories.push(path);
      if (limits && files.length + directories.length > limits.maxFiles)
        throw new Error("FILE_TRANSFER_LIMIT");
      const reader = entry.createReader();
      while (true) {
        const children = await new Promise<Entry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (!children.length) break;
        for (const child of children) await visit(child, path);
      }
    }
  };
  for (const root of roots) await visit(root, "");
  validateDrop(files);
  if (items.filter((item) => item.kind === "file").length > roots.length)
    throw new Error("VIRTUAL_FILES_DROP_UNSUPPORTED");
  return { files, paths, directories };
}
