const CREDENTIAL_FILES = new Set([
  ".envrc",
  ".npmrc",
  ".yarnrc",
  ".yarnrc.yml",
  ".pypirc",
  ".netrc",
  ".pgpass",
  ".my.cnf",
  "credentials",
  "service-account.json",
  "service_account.json",
  "server.properties",
]);

/** Recognize common credential files without reading or exposing their contents. */
export function isSensitiveFile(path: string): boolean {
  const normalized = path.replaceAll("\\", "/").toLowerCase();
  const name = normalized.split("/").pop() ?? "";
  if (name === ".env" || name.startsWith(".env.")) return true;
  if (/^id_(rsa|dsa|ecdsa|ed25519)(_sk)?$/.test(name)) return true;
  if (/\.(key|pem|p12|pfx|jks|keystore)$/.test(name)) return true;
  if (/(^|\/)\.(aws|ssh)\/(config|credentials)$/.test(normalized)) return true;
  if (
    /^(secrets?|credentials)([._-][\w.-]+)?\.(json|ya?ml|toml|ini|conf|env)$/.test(
      name,
    )
  )
    return true;
  return CREDENTIAL_FILES.has(name);
}
