import { ServiceBotIdentityService } from '../service-bot-identity.service';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import type { PrismaService } from '@/prisma/prisma.service';

describe('Bot identity credentials and ownership', () => {
  const oldKey = process.env.SERVICE_ENVIRONMENT_KEY; const originalFetch = global.fetch;
  const db = { service: { findFirst: jest.fn() } }; const remote = jest.fn();
  beforeEach(() => { jest.resetAllMocks(); process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32); global.fetch = remote; });
  afterAll(() => { global.fetch = originalFetch; if (oldKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY; else process.env.SERVICE_ENVIRONMENT_KEY = oldKey; });
  const service = (values: Record<string, string>) => ({ id: 'service-1', installStatus: 'INSTALLED', category: { key: 'discord_bot' }, eggConfiguration: { environmentEncrypted: encryptServiceEnvironment('service-1', values) } });
  it('does not fetch identity for another owner', async () => {
    db.service.findFirst.mockResolvedValue(null);
    await expect(new ServiceBotIdentityService(db as unknown as PrismaService).get(8, 'service-1')).rejects.toThrow('not found'); expect(remote).not.toHaveBeenCalled();
  });
  it('returns safe identity only and rechecks ownership before using the cache', async () => {
    db.service.findFirst.mockResolvedValue(service({ DISCORD_TOKEN: 'private-token' }));
    remote.mockResolvedValue(new Response(JSON.stringify({ bot: true, id: '123456', username: 'Test bot', avatar: null }), { status: 200 }));
    const identity = new ServiceBotIdentityService(db as unknown as PrismaService);
    expect(await identity.get(7, 'service-1')).toEqual({ platform: 'discord', name: 'Test bot' });
    expect(remote.mock.calls[0][1].headers.Authorization).toBe('Bot private-token');
    db.service.findFirst.mockResolvedValue(null);
    await expect(identity.get(8, 'service-1')).rejects.toThrow(); expect(remote).toHaveBeenCalledTimes(1);
  });
  it('does not guess when multiple different token variables are configured', async () => {
    db.service.findFirst.mockResolvedValue(service({ TOKEN: 'one', BOT_TOKEN: 'two' }));
    expect(await new ServiceBotIdentityService(db as unknown as PrismaService).get(7, 'service-1')).toBeNull(); expect(remote).not.toHaveBeenCalled();
  });
  it('never propagates remote errors containing a credential', async () => {
    db.service.findFirst.mockResolvedValue(service({ TOKEN: 'private-token' })); remote.mockRejectedValue(new Error('private-token'));
    expect(await new ServiceBotIdentityService(db as unknown as PrismaService).get(7, 'service-1')).toBeNull();
  });
});
