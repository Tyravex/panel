const secretKey =
  /password|passwd|secret|token|api.?key|access.?key|authorization|cookie|credential|private.?key|connection.?string|mongo.?uri|database.?url|environment.?values|file.?content/i;
const secretText =
  /:\/\/[^/\s]+@|[?&](token|key|api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|signature|authorization)=|-----BEGIN .*PRIVATE KEY|^Bearer\s/i;

// Older rows also pass this boundary; raw legacy metadata is never exposed.
export function redactAuditMetadata(value: unknown, depth = 0): unknown {
  if (depth > 20) return '[REDACTED]';
  if (typeof value === 'string')
    return secretText.test(value) ? '[REDACTED]' : value.slice(0, 10000);
  if (Array.isArray(value))
    return value
      .slice(0, 500)
      .map((item) => redactAuditMetadata(item, depth + 1));
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 500)
        .map(([key, item]) => [
          key,
          secretKey.test(key)
            ? '[REDACTED]'
            : redactAuditMetadata(item, depth + 1),
        ]),
    );
  return value;
}
