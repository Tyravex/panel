import type { TFunction } from "i18next";

export class FileOperationError extends Error {
  constructor(
    public readonly translationKey: string,
    public readonly parameters: Record<string, string | number> = {},
  ) {
    super(translationKey);
    this.name = "FileOperationError";
  }
}

export function fileOperationMessage(
  error: unknown,
  t: TFunction,
  fallbackKey: string,
): string {
  return error instanceof FileOperationError
    ? t(error.translationKey, error.parameters)
    : t(fallbackKey);
}
