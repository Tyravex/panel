import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import type { LookupFunction } from 'node:net';
import { isPublicRegistryIp } from '@/infrastructure/http/public-url';
import { PLUGIN_PACKAGE_LIMITS } from '../../package/plugin-package-policy';
import { validatePluginDownloadUrl } from './plugin-package-url';

@Injectable()
export class PluginPackageDownloadService {
  private active = 0;

  async download(source: string): Promise<Buffer> {
    if (this.active >= 2)
      throw new ServiceUnavailableException('PLUGIN_DOWNLOAD_BUSY');
    this.active++;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const initial = validatePluginDownloadUrl(source);
      let current = initial;
      for (let redirects = 0; redirects <= 3; redirects++) {
        const result = await this.read(current, controller.signal);
        if (Buffer.isBuffer(result)) return result;
        current = validatePluginDownloadUrl(
          new URL(result, current).href,
          initial,
        );
      }
      throw new Error('Too many package redirects');
    } catch {
      throw new ServiceUnavailableException('PLUGIN_PACKAGE_DOWNLOAD_FAILED');
    } finally {
      clearTimeout(timer);
      this.active--;
    }
  }

  private async read(url: URL, signal: AbortSignal): Promise<Buffer | string> {
    // Pin a validated public IPv4 address so a second DNS lookup cannot rebind it.
    const addresses = await new Promise<{ address: string; family: number }[]>(
      (resolve, reject) => {
        const abort = () => reject(new Error('Package download timeout'));
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort();
        void lookup(url.hostname, { all: true, family: 4, verbatim: true })
          .then(resolve, reject)
          .finally(() => signal.removeEventListener('abort', abort));
      },
    );
    if (
      signal.aborted ||
      !addresses.length ||
      addresses.some((entry) => !isPublicRegistryIp(entry.address))
    ) {
      throw new Error('Unsafe package address');
    }
    const address = addresses[0].address;
    const pinned: LookupFunction = (_host, options, callback) => {
      if (typeof options === 'object' && options?.all)
        callback(null, [{ address, family: 4 }]);
      else callback(null, address, 4);
    };
    return new Promise((resolve, reject) => {
      const req = request(
        url,
        {
          method: 'GET',
          lookup: pinned,
          signal,
          agent: false,
          headers: {
            Accept: 'application/octet-stream',
            'Accept-Encoding': 'identity',
            'User-Agent': 'Tyravex-Plugin-Updater/1',
          },
        },
        (response) => {
          if (
            [301, 302, 303, 307, 308].includes(response.statusCode ?? 0) &&
            response.headers.location
          ) {
            const location = response.headers.location;
            response.destroy();
            resolve(location);
            return;
          }
          const encoding = response.headers['content-encoding'];
          const declared = response.headers['content-length'];
          const size = declared === undefined ? null : Number(declared);
          if (
            response.statusCode !== 200 ||
            (encoding && encoding !== 'identity') ||
            (size !== null &&
              (!Number.isSafeInteger(size) ||
                size < 1 ||
                size > PLUGIN_PACKAGE_LIMITS.maxArchiveBytes))
          ) {
            response.destroy();
            reject(new Error('Invalid package response'));
            return;
          }
          const chunks: Buffer[] = [];
          let bytes = 0;
          response.on('data', (chunk: Buffer) => {
            bytes += chunk.length;
            if (bytes > PLUGIN_PACKAGE_LIMITS.maxArchiveBytes) {
              response.destroy();
              reject(new Error('Package too large'));
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () => {
            if (
              !response.complete ||
              !bytes ||
              (size !== null && size !== bytes)
            )
              reject(new Error('Incomplete package'));
            else resolve(Buffer.concat(chunks, bytes));
          });
          response.on('aborted', () => reject(new Error('Package aborted')));
          response.on('error', reject);
        },
      );
      req.on('error', reject);
      req.end();
    });
  }
}
