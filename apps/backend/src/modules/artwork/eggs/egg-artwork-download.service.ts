import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import type { LookupFunction } from 'node:net';
import { isPublicRegistryIp } from '@/infrastructure/http/public-url';

@Injectable()
export class EggArtworkDownloadService {
  async download(source: string): Promise<Buffer> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const url = new URL(source);
      if (
        url.protocol !== 'https:' ||
        url.hostname !== 'raw.githubusercontent.com' ||
        url.port ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/[a-f0-9]{40}\//.test(
          url.pathname,
        )
      )
        throw new Error();
      const addresses = await Promise.race([
        lookup(url.hostname, { all: true, verbatim: true }),
        new Promise<never>((_, reject) =>
          controller.signal.addEventListener(
            'abort',
            () => reject(new Error()),
            { once: true },
          ),
        ),
      ]);
      if (
        controller.signal.aborted ||
        !addresses.length ||
        addresses.some((entry) => !isPublicRegistryIp(entry.address))
      )
        throw new Error();
      const chosen = addresses[0];
      const pinned: LookupFunction = (_host, options, callback) => {
        if (typeof options === 'object' && options?.all)
          callback(null, [chosen]);
        else callback(null, chosen.address, chosen.family);
      };
      return await new Promise<Buffer>((resolve, reject) => {
        const req = request(
          url,
          {
            method: 'GET',
            lookup: pinned,
            signal: controller.signal,
            agent: false,
            headers: {
              Accept: 'image/png,image/jpeg,image/webp',
              'Accept-Encoding': 'identity',
              'User-Agent': 'Tyravex-Egg-Artwork/1',
            },
          },
          (response) => {
            const length = response.headers['content-length'];
            if (
              response.statusCode !== 200 ||
              (response.headers['content-encoding'] &&
                response.headers['content-encoding'] !== 'identity') ||
              (length !== undefined &&
                (!Number.isSafeInteger(Number(length)) ||
                  Number(length) < 0 ||
                  Number(length) > 5 * 1024 * 1024))
            ) {
              response.destroy();
              reject(new Error());
              return;
            }
            let size = 0;
            const chunks: Buffer[] = [];
            response.on('data', (chunk: Buffer) => {
              size += chunk.length;
              if (size > 5 * 1024 * 1024) {
                response.destroy();
                reject(new Error());
              } else chunks.push(chunk);
            });
            response.on('end', () => resolve(Buffer.concat(chunks, size)));
            response.on('error', reject);
            response.on('aborted', () => reject(new Error()));
          },
        );
        req.on('error', reject);
        req.end();
      });
    } catch {
      throw new ServiceUnavailableException('EGG_ARTWORK_DOWNLOAD_FAILED');
    } finally {
      clearTimeout(timer);
    }
  }
}
