/** Writes may normalize managed settings; the digest always identifies saved bytes. */
export interface ServiceFileWriteResult {
  sha256: string;
  contentBase64?: string;
  networkManaged?: boolean;
}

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
