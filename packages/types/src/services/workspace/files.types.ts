/** Writes may normalize managed settings; the digest always identifies saved bytes. */
export interface ServiceFileWriteResult {
  sha256: string;
  contentBase64?: string;
  networkManaged?: boolean;
}
