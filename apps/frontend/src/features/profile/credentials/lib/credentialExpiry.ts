export function defaultCredentialExpiry(now = Date.now()) {
  const date = new Date(now + 30 * 86400000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
