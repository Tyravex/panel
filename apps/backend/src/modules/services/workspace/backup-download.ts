import { BadRequestException } from '@nestjs/common';
import { createHash, type Hash } from 'node:crypto';

const MAX_CHUNK = 4 * 1024 * 1024;
const MAX_ARCHIVE = 2 * 1024 * 1024 * 1024 + 512 * 1024 * 1024;

/** Validate the agent stream before writing each chunk, including the final digest.
 * Older archive-only agents remain supported without inventing checksum metadata.
 */
export class BackupDownload {
  private position = 0;
  private initialized = false;
  private format: 'tar' | 'tar.gz' = 'tar.gz';
  private total?: number;
  private checksum?: string;
  private hash?: Hash;

  get offset() {
    return this.position;
  }

  accept(result: Record<string, unknown>) {
    const invalid = () => {
      throw new BadRequestException('BACKUP_DOWNLOAD_INVALID');
    };
    const encoded = result.contentBase64;
    if (
      typeof encoded !== 'string' ||
      encoded.length > Math.ceil(MAX_CHUNK / 3) * 4 ||
      typeof result.eof !== 'boolean'
    )
      return invalid();
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length > MAX_CHUNK || bytes.toString('base64') !== encoded)
      return invalid();
    const format =
      result.format === undefined || result.format === ''
        ? 'tar.gz'
        : result.format;
    if (format !== 'tar' && format !== 'tar.gz') return invalid();
    const metadata = result.bytes !== undefined || result.sha256 !== undefined;
    if (
      metadata &&
      (!Number.isSafeInteger(result.bytes) ||
        (result.bytes as number) < 0 ||
        (result.bytes as number) > MAX_ARCHIVE ||
        typeof result.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/.test(result.sha256))
    )
      return invalid();
    const total = metadata ? (result.bytes as number) : undefined;
    const checksum = metadata ? (result.sha256 as string) : undefined;
    if (
      this.initialized &&
      (this.total !== total ||
        this.checksum !== checksum ||
        this.format !== format)
    )
      return invalid();
    const next = this.position + bytes.length;
    if (
      next > MAX_ARCHIVE ||
      (!bytes.length && !result.eof) ||
      (total !== undefined && (next > total || result.eof !== (next === total)))
    )
      return invalid();
    if (!this.initialized) {
      this.total = total;
      this.checksum = checksum;
      this.format = format;
      if (metadata) this.hash = createHash('sha256');
      this.initialized = true;
    }
    this.hash?.update(bytes);
    // Withhold the final chunk on mismatch so Content-Length exposes an incomplete download.
    if (result.eof && this.hash && this.hash.digest('hex') !== this.checksum)
      return invalid();
    this.position = next;
    return {
      bytes,
      eof: result.eof,
      format: this.format,
      total: this.total,
      checksum: this.checksum,
    };
  }
}
