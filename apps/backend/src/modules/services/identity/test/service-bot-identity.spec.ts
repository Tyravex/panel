import { ServiceBotIdentityService } from '../service-bot-identity.service';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ServiceWorkspaceBroker } from '../../workspace/service-workspace.broker';
import type { BotIdentitySelection } from '@shared/types';

const flush = () => new Promise<void>((done) => setImmediate(done));
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const discord = (name = 'Test bot', avatar: string | null = null) =>
  new Response(
    JSON.stringify({ bot: true, id: '123456', username: name, avatar }),
  );

describe('Bot identity credentials, background work and authorization', () => {
  const oldKey = process.env.SERVICE_ENVIRONMENT_KEY;
  const originalFetch = global.fetch;
  const db = {
    service: { findFirst: jest.fn(), findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
  };
  const remote = jest.fn(),
    execute = jest.fn(),
    unsubscribe = jest.fn();
  const remoteCall = (index: number) =>
    remote.mock.calls[index] as [
      string,
      { headers?: { Authorization?: string } },
    ];
  const instances: ServiceBotIdentityService[] = [];
  let invalidate: (id: string) => void;
  const service = (values: Record<string, string>) => ({
    id: 'service-1',
    userId: 7,
    installStatus: 'INSTALLED',
    updatedAt: new Date(1000),
    category: { key: 'discord_bot' },
    eggConfiguration: {
      updatedAt: new Date(1000),
      environmentEncrypted: encryptServiceEnvironment('service-1', values),
    },
  });
  let record: ReturnType<typeof service>;
  const create = (workspace = false) => {
    const value = new ServiceBotIdentityService(
      db as unknown as PrismaService,
      workspace
        ? ({
            execute,
            onInvalidated: (listener: (id: string) => void) => {
              invalidate = listener;
              return unsubscribe;
            },
          } as unknown as ServiceWorkspaceBroker)
        : undefined,
    );
    instances.push(value);
    return value;
  };
  const completed = async (
    identity: ServiceBotIdentityService,
    selection: BotIdentitySelection = { source: 'auto' },
  ) => {
    await identity.resolve(7, 'service-1', selection);
    await flush();
    return identity.resolve(7, 'service-1', selection);
  };
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
    global.fetch = remote;
    record = service({ TOKEN: 'private-token' });
    db.service.findFirst.mockImplementation(() => Promise.resolve(record));
    db.service.findUnique.mockImplementation(() =>
      Promise.resolve({ userId: record.userId }),
    );
    db.user.findFirst.mockResolvedValue({ id: 7 });
    db.serviceMember.findUnique.mockResolvedValue(null);
    execute.mockResolvedValue({ contentBase64: '' });
    remote.mockImplementation(() => Promise.resolve(discord()));
  });
  afterEach(async () => {
    instances.splice(0).forEach((identity) => identity.onModuleDestroy());
    await flush();
    jest.restoreAllMocks();
  });
  afterAll(() => {
    global.fetch = originalFetch;
    if (oldKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = oldKey;
  });
  it('does not fetch identity for another owner or an inactive account', async () => {
    const identity = create();
    await expect(identity.get(8, 'service-1')).rejects.toThrow('not found');
    db.user.findFirst.mockResolvedValue(null);
    await expect(identity.get(7, 'service-1')).rejects.toThrow(
      'SERVICE_ACTOR_ACCESS_REVOKED',
    );
    expect(remote).not.toHaveBeenCalled();
  });
  it('returns pending without waiting for .env, shares a cold load and checks all sources before resolving', async () => {
    const env = deferred<{ contentBase64: string }>();
    execute.mockReturnValue(env.promise);
    const identity = create(true);
    for (const refresh of [false, false, true])
      expect(
        identity.metadata(
          await identity.resolve(7, 'service-1', { source: 'auto' }, refresh),
        ),
      ).toEqual({ status: 'PENDING', avatarVersion: null, refreshing: true });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(remote).not.toHaveBeenCalled();
    env.resolve({
      contentBase64: Buffer.from('TOKEN=private-token').toString('base64'),
    });
    await flush();
    expect((await identity.resolve(7, 'service-1')).identity?.name).toBe(
      'Test bot',
    );
    expect(remote).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(7, 'service-1', 'files.read', {
      path: '/.env',
    });
  });
  it('returns only public metadata with an observation time and rechecks cached actor access', async () => {
    const identity = create();
    expect(await identity.get(7, 'service-1')).toBeNull();
    await flush();
    const result = await identity.resolve(7, 'service-1');
    expect(result.identity).toEqual({ platform: 'discord', name: 'Test bot' });
    expect(identity.metadata(result)).toMatchObject({
      status: 'NO_AVATAR',
    });
    expect(identity.metadata(result).observedAt).toEqual(expect.any(String));
    expect(JSON.stringify(identity.metadata(result))).not.toContain(
      'private-token',
    );
    expect(remoteCall(0)[1].headers?.Authorization).toBe('Bot private-token');
    db.user.findFirst.mockResolvedValue(null);
    await expect(identity.resolve(7, 'service-1')).rejects.toThrow(
      'SERVICE_ACTOR_ACCESS_REVOKED',
    );
    expect(remote).toHaveBeenCalledTimes(1);
  });
  it('does not guess between token names or conflicting panel/file sources', async () => {
    record = service({ TOKEN: 'one', BOT_TOKEN: 'two' });
    const identity = create(true);
    expect((await completed(identity)).status).toBe('TOKEN_AMBIGUOUS');
    expect(remote).not.toHaveBeenCalled();
    record = service({ DISCORD_TOKEN: 'panel-token' });
    record.updatedAt = new Date(2000);
    execute.mockResolvedValue({
      contentBase64: Buffer.from('TOKEN=file-token').toString('base64'),
    });
    expect((await completed(identity)).status).toBe('TOKEN_AMBIGUOUS');
    expect(remote).not.toHaveBeenCalled();
    expect(
      (await completed(identity, { source: 'file', key: 'TOKEN' })).identity
        ?.name,
    ).toBe('Test bot');
    expect(remoteCall(0)[1].headers?.Authorization).toBe('Bot file-token');
  });
  it('sanitizes credential-bearing remote errors and unavailable file diagnostics', async () => {
    remote.mockRejectedValue(new Error('private-token'));
    const identity = create(true);
    expect(identity.metadata(await completed(identity))).toEqual({
      status: 'REMOTE_UNAVAILABLE',
      avatarVersion: null,
    });
    execute.mockRejectedValue(new Error('private-credential-in-error'));
    expect(
      identity.metadata(
        await completed(identity, { source: 'file', key: 'TOKEN' }),
      ),
    ).toEqual({ status: 'SOURCE_UNAVAILABLE', avatarVersion: null });
  });
  it('proxies avatar bytes without forwarding bot credentials to the CDN', async () => {
    remote.mockImplementation((url: string) =>
      Promise.resolve(
        url === 'https://discord.com/api/v10/users/@me'
          ? discord('Avatar bot', 'a'.repeat(32))
          : new Response(new Uint8Array([137, 80, 78, 71]), {
              headers: { 'content-type': 'image/png' },
            }),
      ),
    );
    const identity = create();
    const result = await completed(identity, { source: 'panel', key: 'TOKEN' });
    expect(result.status).toBe('READY');
    expect(identity.metadata(result).avatarVersion).toMatch(/^[a-f0-9]{16}$/);
    expect(JSON.stringify(identity.metadata(result))).not.toMatch(
      /private-token|avatar.*data/,
    );
    expect(remoteCall(1)[0]).toBe(
      `https://cdn.discordapp.com/avatars/123456/${'a'.repeat(32)}.png?size=128`,
    );
    expect(remoteCall(1)[1].headers).toBeUndefined();
  });
  it('throttles repeated forced background refreshes', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(100000);
    const identity = create();
    await completed(identity);
    await Promise.all([
      identity.resolve(7, 'service-1', { source: 'auto' }, true),
      identity.resolve(7, 'service-1', { source: 'auto' }, true),
    ]);
    await flush();
    expect(remote).toHaveBeenCalledTimes(2);
    await identity.resolve(7, 'service-1', { source: 'auto' }, true);
    await flush();
    expect(remote).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(111000);
    await identity.resolve(7, 'service-1', { source: 'auto' }, true);
    await flush();
    expect(remote).toHaveBeenCalledTimes(3);
  });
  it('rejects publication when the actor is suspended during a remote request', async () => {
    const request = deferred<Response>();
    remote.mockReturnValue(request.promise);
    const identity = create();
    await identity.resolve(7, 'service-1');
    await flush();
    expect(remote).toHaveBeenCalledTimes(1);
    db.user.findFirst.mockResolvedValue(null);
    request.resolve(discord('Must not publish'));
    await flush();
    db.user.findFirst.mockResolvedValue({ id: 7 });
    expect((await identity.resolve(7, 'service-1')).status).toBe('PENDING');
  });
  it('rechecks member grants before handing back an existing cached image', async () => {
    db.serviceMember.findUnique.mockResolvedValue({
      permissions: ['service:view', 'service:appearance:view'],
      user: { isActive: true },
    });
    const identity = create();
    await identity.resolve(8, 'service-1');
    await flush();
    expect((await identity.resolve(8, 'service-1')).identity?.name).toBe(
      'Test bot',
    );
    db.serviceMember.findUnique.mockResolvedValue({
      permissions: [],
      user: { isActive: true },
    });
    await expect(identity.resolve(8, 'service-1')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
  });
  it.each(['configuration', 'owner'] as const)(
    'does not publish an in-flight result after a %s change',
    async (change) => {
      const request = deferred<Response>();
      remote.mockReturnValue(request.promise);
      const identity = create();
      await identity.resolve(7, 'service-1');
      await flush();
      if (change === 'configuration')
        record.eggConfiguration.updatedAt = new Date(2000);
      else record.userId = 8;
      request.resolve(discord('Obsolete'));
      await flush();
      if (change === 'owner') {
        await expect(identity.resolve(7, 'service-1')).rejects.toThrow(
          'not found',
        );
        record.userId = 7;
      }
      expect((await identity.resolve(7, 'service-1')).status).toBe('PENDING');
    },
  );
  it('invalidates workspace mutations by service and discards late old results', async () => {
    const request = deferred<Response>();
    remote
      .mockReturnValueOnce(request.promise)
      .mockImplementation(() => Promise.resolve(discord('New')));
    const identity = create(true);
    await identity.resolve(7, 'service-1');
    await flush();
    invalidate('other-service');
    expect((await identity.resolve(7, 'service-1')).status).toBe('PENDING');
    expect(remote).toHaveBeenCalledTimes(1);
    invalidate('service-1');
    request.resolve(discord('Old'));
    await flush();
    expect((await identity.resolve(7, 'service-1')).status).toBe('PENDING');
    await flush();
    expect((await identity.resolve(7, 'service-1')).identity?.name).toBe('New');
    expect(remote).toHaveBeenCalledTimes(2);
    identity.onModuleDestroy();
    expect(unsubscribe).toHaveBeenCalled();
  });
});
