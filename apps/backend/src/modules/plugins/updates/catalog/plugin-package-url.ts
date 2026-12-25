import { isIP } from 'node:net';

const GITHUB_ASSET_HOSTS = new Set([
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
]);

export function isGitHubReleaseUrl(url: URL): boolean {
  return (
    url.hostname === 'github.com' &&
    /^\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/.+/.test(url.pathname)
  );
}

export function validatePluginDownloadUrl(value: string, initial?: URL): URL {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    url.hash ||
    isIP(url.hostname) ||
    url.hostname.startsWith('[') ||
    !url.hostname.includes('.') ||
    /(?:^|\.)(?:localhost|local|internal|test|invalid|example)$/.test(
      url.hostname,
    )
  ) {
    throw new Error('Unsafe package URL');
  }
  if (!initial && url.search)
    throw new Error('Catalog download URLs cannot contain query strings');
  if (initial) {
    const allowed = isGitHubReleaseUrl(initial)
      ? GITHUB_ASSET_HOSTS.has(url.hostname)
      : url.origin === initial.origin;
    if (!allowed) throw new Error('Unsafe package redirect');
  }
  return url;
}
