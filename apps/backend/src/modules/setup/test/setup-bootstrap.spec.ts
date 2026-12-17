import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { NestFactory } from '@nestjs/core';
import { PrismaService } from '@/prisma/prisma.service';
import { isFreshInstallation } from '../setup-state';
import { runFirstSetup } from '../setup.bootstrap';
import { prepareSetupToken } from '../setup-token-file';

jest.mock('@nestjs/core', () => ({ NestFactory: { create: jest.fn() } }));
jest.mock('@/prisma/prisma.service', () => ({ PrismaService: jest.fn() }));
jest.mock('../setup-state', () => ({ isFreshInstallation: jest.fn() }));
jest.mock('../setup.module', () => ({ SetupModule: class {} }));
jest.mock('../setup.service', () => ({ SetupService: class {} }));
jest.mock('@/cors-origins', () => ({
  getCorsOrigins: () => ['http://localhost:5173'],
}));

describe('first-run token output lifecycle', () => {
  const keys = [
    'TYRAVEX_SETUP_ENABLED',
    'TYRAVEX_SETUP_TOKEN_FILE',
    'TYRAVEX_SETUP_TOKEN_MATERIAL',
    'TYRAVEX_DATA_DIRECTORY',
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  const root = mkdtempSync(join(tmpdir(), 'tyravex-setup-bootstrap-'));
  const probe = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $queryRaw: jest.fn(),
    systemTask: {
      updateMany: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };
  const app = {
    init: jest.fn(),
    get: jest.fn(),
    enableCors: jest.fn(),
    enableShutdownHooks: jest.fn(),
    listen: jest.fn(),
    close: jest.fn(),
  };
  let log: jest.SpyInstance;
  let createApp: jest.SpyInstance;
  let directory: string;
  beforeEach(() => {
    jest.resetAllMocks();
    for (const key of keys) delete process.env[key];
    directory = join(root, `case-${Math.random().toString(16).slice(2)}`);
    process.env.TYRAVEX_SETUP_ENABLED = 'true';
    process.env.TYRAVEX_DATA_DIRECTORY = directory;
    probe.$connect.mockResolvedValue(undefined);
    probe.$disconnect.mockResolvedValue(undefined);
    probe.systemTask.updateMany.mockResolvedValue({ count: 0 });
    probe.systemTask.findMany.mockResolvedValue([]);
    probe.systemTask.count.mockResolvedValue(0);
    probe.$queryRaw.mockResolvedValue([{ count: 0n }]);
    jest
      .mocked(PrismaService)
      .mockImplementation(() => probe as unknown as PrismaService);
    jest.mocked(isFreshInstallation).mockResolvedValue(true);
    createApp = jest
      .spyOn(NestFactory, 'create')
      .mockResolvedValue(app as never);
    app.init.mockResolvedValue(undefined);
    app.listen.mockResolvedValue(undefined);
    app.close.mockResolvedValue(undefined);
    app.get.mockImplementation((provider: unknown) =>
      provider === PrismaService ? probe : { finished: Promise.resolve() },
    );
    log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => log.mockRestore());
  afterAll(() => {
    for (const key of keys)
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    if (
      !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
      !basename(root).startsWith('tyravex-setup-bootstrap-')
    )
      throw new Error('Unsafe test cleanup');
    rmSync(root, { recursive: true, force: true });
  });
  it('logs the persisted code only after the setup listener has started', async () => {
    await runFirstSetup(3000);
    const file = join(directory, 'setup-token');
    const token = readFileSync(file, 'utf8').trim();
    expect(log).toHaveBeenCalledWith(`Installation code: ${token}`);
    expect(log).toHaveBeenCalledWith(`Installation code file: ${file}`);
    expect(app.listen.mock.invocationCallOrder[0]).toBeLessThan(
      log.mock.invocationCallOrder[0],
    );
    expect(app.close).toHaveBeenCalledTimes(1);
  });
  it('binds native setup only to the explicitly configured loopback interface', async () => {
    await runFirstSetup(3001, '127.0.0.1');
    expect(app.listen).toHaveBeenCalledWith(3001, '127.0.0.1');
  });
  it('accepts Docker-provided material but removes it from the application environment', async () => {
    process.env.TYRAVEX_SETUP_TOKEN_MATERIAL = 'ab'.repeat(32);
    await runFirstSetup(3000);
    expect(process.env.TYRAVEX_SETUP_TOKEN_MATERIAL).toBeUndefined();
    expect(readFileSync(join(directory, 'setup-token'), 'utf8').trim()).toBe(
      'ab'.repeat(32),
    );
  });
  it('does not create or print a code when setup is disabled', async () => {
    process.env.TYRAVEX_SETUP_ENABLED = 'false';
    process.env.TYRAVEX_SETUP_TOKEN_MATERIAL = 'unused-material';
    await runFirstSetup(3000);
    expect(process.env.TYRAVEX_SETUP_TOKEN_MATERIAL).toBeUndefined();
    expect(existsSync(directory)).toBe(false);
    expect(createApp).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it('resumes committed reset setup with the protected new code even when first-run mode is disabled', async () => {
    const current = prepareSetupToken({ directory });
    process.env.TYRAVEX_SETUP_ENABLED = 'false';
    process.env.TYRAVEX_SETUP_TOKEN_MATERIAL = 'ab'.repeat(32);
    probe.systemTask.findMany.mockResolvedValueOnce([]).mockResolvedValue([
      {
        id: 'completed-reset',
        status: 'RESET_DONE',
        payload: {
          selection: { mode: 'full', keep: [] },
          fingerprint: 'f'.repeat(64),
          expiresAt: new Date().toISOString(),
          confirmation: 'RESET test',
        },
        result: { phase: 'SETUP_READY' },
      },
    ]);
    await runFirstSetup(3000);
    expect(app.listen).toHaveBeenCalledWith(3000);
    expect(readFileSync(current.file, 'utf8').trim()).toBe(current.token);
    expect(log).toHaveBeenCalledWith(`Installation code: ${current.token}`);
    expect(process.env.TYRAVEX_SETUP_TOKEN_MATERIAL).toBeUndefined();
  });
  it('does not mark another live process reset as interrupted', async () => {
    probe.systemTask.count.mockResolvedValue(1);
    probe.$queryRaw.mockResolvedValue([{ count: 1n }]);
    await expect(runFirstSetup(3000)).rejects.toThrow('RESET_ALREADY_ACTIVE');
    expect(probe.systemTask.updateMany).not.toHaveBeenCalled();
    expect(app.listen).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it('does not create or print a code for an already initialized installation', async () => {
    jest.mocked(isFreshInstallation).mockResolvedValue(false);
    await runFirstSetup(3000);
    expect(existsSync(directory)).toBe(false);
    expect(log).not.toHaveBeenCalled();
    expect(probe.$disconnect).toHaveBeenCalledTimes(1);
  });
  it('does not print a code when another process has already completed setup', async () => {
    jest
      .mocked(isFreshInstallation)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    await runFirstSetup(3000);
    expect(app.listen).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(app.close).toHaveBeenCalledTimes(1);
  });
  it('does not print a code on a failed listener startup', async () => {
    app.listen.mockRejectedValue(new Error('TEST_LISTEN_FAILED'));
    await expect(runFirstSetup(3000)).rejects.toThrow('TEST_LISTEN_FAILED');
    expect(log).not.toHaveBeenCalled();
    expect(app.close).toHaveBeenCalledTimes(1);
  });
});
