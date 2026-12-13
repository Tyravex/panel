import {
  panelUpdateVersion,
  type PanelReleaseStatus,
  type PanelUpdateSettings,
} from '@shared/types';
import { stableReleaseVersion } from './release-version';

/** Compare supported release versions, independently of publication dates. */
export function comparePanelVersions(
  left: string,
  right: string,
): number | null {
  const parse = (raw: string) => {
    const value = panelUpdateVersion(raw) ?? stableReleaseVersion(raw);
    if (!value) return null;
    const [core, suffix] = value.split('-');
    const [kind, sequence] = suffix?.split('.') ?? [];
    return [
      ...core.split('.').map(BigInt),
      BigInt(kind === 'beta' ? 0 : kind === 'rc' ? 1 : 2),
      BigInt(sequence ?? 0),
    ];
  };
  const a = parse(left),
    b = parse(right);
  if (!a || !b) return null;
  for (let index = 0; index < a.length; index++) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

export function selectPanelRelease(
  raw: unknown,
  policy: PanelUpdateSettings,
): PanelReleaseStatus['latest'] {
  const values = Array.isArray(raw) ? raw : [raw];
  const eligible: NonNullable<PanelReleaseStatus['latest']>[] = [];
  for (const item of values) {
    if (!item || typeof item !== 'object') continue;
    const value = item as Record<string, unknown>;
    if (value.draft === true || typeof value.tag_name !== 'string') continue;
    const version =
      panelUpdateVersion(value.tag_name) ??
      stableReleaseVersion(value.tag_name);
    if (
      !version ||
      (policy.channel === 'stable' &&
        (value.prerelease === true || version.includes('-')))
    )
      continue;
    if (value.prerelease === true && !version.includes('-')) continue;
    if (
      typeof value.published_at !== 'string' ||
      !Number.isFinite(Date.parse(value.published_at))
    )
      continue;
    eligible.push({
      version,
      tag: value.tag_name,
      publishedAt: value.published_at,
      url: `https://github.com/Tyravex/panel/releases/tag/${encodeURIComponent(value.tag_name)}`,
      notes: typeof value.body === 'string' ? value.body.slice(0, 20000) : '',
      prerelease: version.includes('-'),
    });
  }
  eligible.sort((a, b) => -(comparePanelVersions(a.version, b.version) ?? 0));
  return (
    (policy.pinnedVersion
      ? eligible.find((value) => value.version === policy.pinnedVersion)
      : eligible[0]) ?? null
  );
}
