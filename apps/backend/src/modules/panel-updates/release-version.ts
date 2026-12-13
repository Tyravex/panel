/** Stable SemVer tags only; a release candidate is never proposed as a stable update. */
export function stableReleaseVersion(tag: unknown): string | null {
  if (typeof tag !== 'string') return null;
  const match =
    /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))(?:\+[0-9A-Za-z.-]+)?$/.exec(
      tag,
    );
  return match?.[1] ?? null;
}
export function newerStableVersion(next: string, previous: string): boolean {
  const a = stableReleaseVersion(next)?.split('.').map(BigInt);
  const candidate =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-rc\.(0|[1-9]\d*)$/.exec(
      previous,
    );
  const b =
    stableReleaseVersion(previous)?.split('.').map(BigInt) ??
    candidate?.slice(1, 4).map(BigInt);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return !!candidate;
}
