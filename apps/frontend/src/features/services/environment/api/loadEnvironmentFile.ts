import { parseEnvironmentFile } from "../parseEnvironmentFile";
import type { EnvironmentFileApi, EnvironmentFormMetadata } from "../types";

export async function loadEnvironmentFile(
  id: string,
  metadata: EnvironmentFormMetadata,
  file: EnvironmentFileApi,
): Promise<EnvironmentFormMetadata> {
  if (!metadata.sourceFileReadable) return metadata;
  try {
    const snapshot = await file.read(id);
    if (!snapshot.exists) return { ...metadata, fileStatus: "missing" };
    try {
      return {
        ...metadata,
        fileValues: parseEnvironmentFile(snapshot.text),
        fileStatus: "loaded",
      };
    } catch {
      return { ...metadata, fileStatus: "invalid" };
    }
  } catch {
    return { ...metadata, fileStatus: "unavailable" };
  }
}
