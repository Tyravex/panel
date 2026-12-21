import { createHash } from 'node:crypto';
import type { Response } from 'express';
import { ServiceWorkspaceController } from '../service-workspace.controller';
import type { ServiceWorkspaceBroker } from '../service-workspace.broker';

const sha256 = createHash('sha256').update('ab').digest('hex');
function fixture(results: Record<string, unknown>[]) {
  const execute = jest.fn();
  results.forEach((result) => execute.mockResolvedValueOnce(result));
  const controller = new ServiceWorkspaceController({
    execute,
  } as unknown as ServiceWorkspaceBroker);
  const response = {
    destroyed: false,
    headersSent: false,
    setHeader: jest.fn(),
    attachment: jest.fn(),
    end: jest.fn(),
    destroy: jest.fn(),
    write: jest.fn(() => {
      response.headersSent = true;
      return true;
    }),
  };
  const download = () =>
    controller.backup(
      { user: { id: 1 } },
      'service-a',
      'copy-a',
      response as unknown as Response,
    );
  return { execute, response, download };
}
const chunk = (text: string, eof: boolean) => ({
  contentBase64: Buffer.from(text).toString('base64'),
  eof,
  bytes: 2,
  sha256,
  format: 'tar',
});

describe('Backup HTTP streaming', () => {
  it('sets verified download metadata and reads at consecutive offsets', async () => {
    const { execute, response, download } = fixture([
      chunk('a', false),
      chunk('b', true),
    ]);
    await download();
    expect(response.setHeader).toHaveBeenCalledWith('Content-Length', 2);
    expect(response.setHeader).toHaveBeenCalledWith(
      'X-Checksum-SHA256',
      sha256,
    );
    expect(response.attachment).toHaveBeenCalledWith('copy-a.tar');
    expect(execute).toHaveBeenNthCalledWith(2, 1, 'service-a', 'backup.read', {
      backupId: 'copy-a',
      offset: 1,
    });
    expect(response.end).toHaveBeenCalledTimes(1);
    expect(response.destroy).not.toHaveBeenCalled();
  });
  it('aborts a truncated stream instead of completing the download', async () => {
    const { response, download } = fixture([
      chunk('a', false),
      chunk('', true),
    ]);
    await download();
    expect(response.write).toHaveBeenCalledTimes(1);
    expect(response.destroy).toHaveBeenCalledTimes(1);
    expect(response.end).not.toHaveBeenCalled();
  });
  it('withholds the final chunk when its checksum does not match', async () => {
    const { response, download } = fixture([
      chunk('a', false),
      chunk('x', true),
    ]);
    await download();
    expect(response.write).toHaveBeenCalledTimes(1);
    expect(response.destroy).toHaveBeenCalledTimes(1);
    expect(response.end).not.toHaveBeenCalled();
  });
  it('returns a normal API error if no download data has been sent yet', async () => {
    const { response, download } = fixture([chunk('x', true)]);
    await expect(download()).rejects.toThrow('BACKUP_DOWNLOAD_INVALID');
    expect(response.write).not.toHaveBeenCalled();
    expect(response.end).not.toHaveBeenCalled();
  });
});
