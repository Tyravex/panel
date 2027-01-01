import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { ServiceUnavailableException } from '@nestjs/common';
import { isPublicRegistryIp } from '@/infrastructure/http/public-url';

const hosts = new Set([
  'api.purpurmc.org',
  'jenkins.canvasmc.io',
  'maven.minecraftforge.net',
  'maven.neoforged.net',
]);

/** Hash official HTTPS bytes before dispatch. Mutable aliases never become an unpinned recipe. */
export async function fingerprintMinecraftArtifact(
  url: string,
): Promise<{ sha256: string; bytes: number }> {
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'https:' ||
    !hosts.has(parsed.hostname) ||
    parsed.port ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  )
    throw new ServiceUnavailableException('SOFTWARE_ARTIFACT_INVALID');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const addresses = await lookup(parsed.hostname, { all: true });
    if (
      !addresses.length ||
      addresses.some((row) => !isPublicRegistryIp(row.address))
    )
      throw new Error('address');
    const address = addresses[0];
    return await new Promise((resolve, reject) => {
      const req = request(
        parsed,
        {
          signal: controller.signal,
          agent: false,
          headers: {
            'User-Agent': 'Tyravex (https://github.com/Tyravex/panel)',
            'Accept-Encoding': 'identity',
          },
          lookup: (_host, options, callback) => {
            if (typeof options === 'object' && options.all)
              callback(null, [address]);
            else callback(null, address.address, address.family);
          },
        },
        (response) => {
          if (
            response.statusCode !== 200 ||
            (response.headers['content-encoding'] &&
              response.headers['content-encoding'] !== 'identity')
          ) {
            response.destroy();
            reject(new Error('response'));
            return;
          }
          const hash = createHash('sha256');
          let bytes = 0;
          response.on('data', (data: Buffer) => {
            bytes += data.length;
            if (bytes > 512 * 1048576) response.destroy(new Error('size'));
            else hash.update(data);
          });
          response.on('error', reject);
          response.on('end', () =>
            bytes
              ? resolve({ bytes, sha256: hash.digest('hex') })
              : reject(new Error('empty')),
          );
        },
      );
      req.on('error', reject);
      req.end();
    });
  } catch {
    throw new ServiceUnavailableException('SOFTWARE_DOWNLOAD_FAILED');
  } finally {
    clearTimeout(timer);
  }
}
