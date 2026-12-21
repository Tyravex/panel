import { createHash } from 'node:crypto';
import { BackupDownload } from '../backup-download';

const digest = (text: string) =>
  createHash('sha256').update(text).digest('hex');
const chunk = (
  text: string,
  eof: boolean,
  bytes = 2,
  sha256 = digest('ab'),
) => ({
  contentBase64: Buffer.from(text).toString('base64'),
  eof,
  bytes,
  sha256,
  format: 'tar',
});

describe('Backup download integrity', () => {
  it('accepts a complete, verified stream and advances the next offset', () => {
    const stream = new BackupDownload();
    expect(stream.accept(chunk('a', false)).total).toBe(2);
    expect(stream.offset).toBe(1);
    expect(stream.accept(chunk('b', true)).eof).toBe(true);
    expect(stream.offset).toBe(2);
  });
  it('supports legacy agents without fabricated size or checksum headers', () => {
    const stream = new BackupDownload();
    expect(
      stream.accept({ contentBase64: 'YQ==', eof: true, format: '' }),
    ).toMatchObject({
      format: 'tar.gz',
      total: undefined,
      checksum: undefined,
    });
  });
  it.each([
    chunk('', false),
    chunk('a', true),
    chunk('abc', true),
    { ...chunk('ab', true), sha256: digest('changed') },
    { ...chunk('ab', true), contentBase64: 'YQ' },
    { ...chunk('ab', true), bytes: -1 },
    { ...chunk('ab', true), eof: 'true' },
    { ...chunk('ab', true), format: '../file' },
  ])('rejects invalid or incomplete download data', (value) => {
    expect(() => new BackupDownload().accept(value)).toThrow(
      'BACKUP_DOWNLOAD_INVALID',
    );
  });
  it('rejects metadata changes and downgrades between chunks', () => {
    const stream = new BackupDownload();
    stream.accept(chunk('a', false));
    expect(() => stream.accept(chunk('b', true, 3))).toThrow();
    expect(() =>
      stream.accept({ contentBase64: 'Yg==', eof: true, format: 'tar' }),
    ).toThrow();
  });
  it('rejects a chunk larger than the transport limit', () => {
    expect(() =>
      new BackupDownload().accept({
        contentBase64: Buffer.alloc(4 * 1024 * 1024 + 1).toString('base64'),
        eof: true,
      }),
    ).toThrow();
  });
});
