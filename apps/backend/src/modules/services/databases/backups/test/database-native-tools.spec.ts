import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { DatabaseTenant } from '../../browser/database-browser';
import { DatabaseNativeTools } from '../database-native-tools';

jest.mock('node:fs/promises', () => ({
  mkdtemp: jest.fn(),
  writeFile: jest.fn(),
  rm: jest.fn(),
}));

describe('Native database client credential cleanup', () => {
  const directory = join(tmpdir(), 'tyravex-db-client-fixture');
  const target: DatabaseTenant = {
    engine: 'mysql',
    hostname: '127.0.0.1',
    port: 3306,
    tls: false,
    username: 'test-user',
    password: 'fixture-only-password',
    database: `txd_${'a'.repeat(24)}`,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(mkdtemp).mockResolvedValue(directory);
    jest.mocked(writeFile).mockResolvedValue(undefined);
    jest.mocked(rm).mockResolvedValue(undefined);
  });

  it.each(['mysql', 'mongodb'] as const)(
    'removes temporary credentials when preparing %s configuration fails',
    async (engine) => {
      jest
        .mocked(writeFile)
        .mockRejectedValue(new Error('Fixture disk failure'));
      await expect(
        new DatabaseNativeTools().launch({ ...target, engine }, false),
      ).rejects.toThrow('Fixture disk failure');
      expect(rm).toHaveBeenCalledWith(directory, {
        recursive: true,
        force: true,
      });
    },
  );

  it('removes credentials when source validation rejects a MongoDB restore', async () => {
    await expect(
      new DatabaseNativeTools().launch(
        { ...target, engine: 'mongodb', sourceDatabase: 'invalid-source' },
        true,
      ),
    ).rejects.toThrow();
    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(rm).toHaveBeenCalledWith(directory, {
      recursive: true,
      force: true,
    });
  });
});
