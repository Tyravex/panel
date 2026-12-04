export function parseEnvironmentFile(text: string): Record<string, string> {
  if (new TextEncoder().encode(text).length > 65536)
    throw new Error("ENV_FILE_TOO_LARGE");
  const result: Record<string, string> = {};
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Z][A-Z0-9_]{0,63})\s*=\s*(.*)$/.exec(
      line.trim(),
    );
    if (!match) throw new Error("INVALID_ENV_FILE");
    let value = match[2];
    if (value.startsWith('"') || value.startsWith("'")) {
      const quoted = /^(["'])(.*)\1(?:\s+#.*)?$/.exec(value);
      if (!quoted) throw new Error("INVALID_ENV_FILE");
      value = quoted[2];
    } else value = value.replace(/\s+#.*$/, "").trimEnd();
    // Imported values remain literal: no expansion, escape evaluation or shell execution.
    if (/[\r\n\0]/.test(value) || new TextEncoder().encode(value).length > 8192)
      throw new Error("INVALID_ENV_VALUE");
    if (Object.prototype.hasOwnProperty.call(result, match[1]))
      throw new Error("DUPLICATE_ENV_KEY");
    result[match[1]] = value;
  }
  if (Object.keys(result).length > 64) throw new Error("TOO_MANY_ENV_VALUES");
  return result;
}
