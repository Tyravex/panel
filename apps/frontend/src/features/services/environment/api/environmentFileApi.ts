import {
  decodeText,
  encodeText,
  workspaceCommand,
  type FileContent,
} from "@/entities/service/api/workspace.api";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import type { EnvironmentFileApi } from "../types";

export function environmentFileApi(admin = false): EnvironmentFileApi {
  return {
    async read(id) {
      try {
        const file = await workspaceCommand<FileContent>(
          id,
          "files.read",
          { path: "/.env" },
          undefined,
          admin,
        );
        const text = decodeText(file.contentBase64);
        if (new TextEncoder().encode(text).length > 65536)
          throw new Error("ENV_FILE_TOO_LARGE");
        return { text, hash: file.sha256, exists: true };
      } catch (reason) {
        if (getApiErrorMessage(reason) === "FILE_NOT_FOUND")
          return { text: "", hash: "", exists: false };
        throw reason;
      }
    },
    async write(id, text, hash) {
      if (new TextEncoder().encode(text).length > 65536 || text.includes("\0"))
        throw new Error("INVALID_ENV_FILE");
      const result = await workspaceCommand<FileContent>(
        id,
        "files.write",
        { path: "/.env", expectedHash: hash, contentBase64: encodeText(text) },
        undefined,
        admin,
      );
      return {
        hash: result.sha256,
        text: result.contentBase64 ? decodeText(result.contentBase64) : text,
      };
    },
  };
}
