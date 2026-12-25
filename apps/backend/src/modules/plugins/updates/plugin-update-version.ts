/** SemVer precedence, including prerelease identifiers; build metadata is not accepted by plugin manifests. */
export function newerPluginVersion(next: string, current: string): boolean {
  const parse = (value: string) =>
    /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(value);
  const a = parse(next);
  const b = parse(current);
  if (!a || !b) return false;
  for (let i = 1; i <= 3; i++)
    if (BigInt(a[i]) !== BigInt(b[i])) return BigInt(a[i]) > BigInt(b[i]);
  if (!a[4] || !b[4]) return !a[4] && !!b[4];
  const x = a[4].split('.');
  const y = b[4].split('.');
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return false;
    if (y[i] === undefined) return true;
    if (x[i] === y[i]) continue;
    const numericX = /^\d+$/.test(x[i]);
    const numericY = /^\d+$/.test(y[i]);
    if (numericX && numericY) return BigInt(x[i]) > BigInt(y[i]);
    if (numericX !== numericY) return !numericX;
    return x[i] > y[i];
  }
  return false;
}
