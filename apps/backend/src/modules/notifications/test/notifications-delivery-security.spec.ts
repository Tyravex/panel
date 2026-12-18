import { sign } from 'jsonwebtoken';
import { Socket } from 'socket.io';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationsGateway } from '../notifications.gateway';
import { createDefaultNotificationPreferences } from '@shared/types';
import { NotificationPreferencesService } from '../notification-preferences.service';

describe('Notifications WebSocket delivery boundaries', () => {
  const secret = 'notifications-delivery-security-test-secret';
  const previousSecret = process.env.JWT_SECRET;
  const sessionFindUnique = jest.fn();
  const userFindUnique = jest.fn();
  let gateway: NotificationsGateway;

  function socket(id: string, userId: number, sessionId: string) {
    const emit = jest.fn();
    const disconnect = jest.fn();
    const jwt = sign(
      { sub: userId, sid: sessionId, tokenType: 'access' },
      secret,
    );
    const client = {
      id,
      connected: true,
      emit,
      disconnect,
      handshake: { headers: { cookie: `access_token=${jwt}` } },
    } as unknown as Socket;
    return { client, emit, disconnect };
  }

  function session(userId: number, id: string) {
    return {
      id,
      userId,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
  }

  beforeAll(() => {
    process.env.JWT_SECRET = secret;
  });
  afterAll(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  beforeEach(() => {
    jest.resetAllMocks();
    gateway = new NotificationsGateway({
      session: { findUnique: sessionFindUnique },
      user: { findUnique: userFindUnique },
    } as unknown as PrismaService);
    userFindUnique.mockImplementation(({ where }: { where: { id: number } }) =>
      Promise.resolve({ id: where.id }),
    );
    sessionFindUnique.mockImplementation(
      ({ where }: { where: { id: string } }) => {
        const userId = where.id === 'session-A' ? 12 : 13;
        return Promise.resolve(session(userId, where.id));
      },
    );
  });

  it('delivers only to sockets owned by the target user', async () => {
    const a = socket('socket-A', 12, 'session-A');
    const b = socket('socket-B', 13, 'session-B');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    await gateway.handleConnection(b.client);
    b.emit.mockClear();
    gateway.server = {
      sockets: {
        sockets: new Map([
          [a.client.id, a.client],
          [b.client.id, b.client],
        ]),
      },
    } as unknown as typeof gateway.server;
    const payload = { content: 'User 12 only' };
    await gateway.sendToUser(12, payload);
    expect(a.emit).toHaveBeenCalledWith('notification', payload);
    expect(b.emit).not.toHaveBeenCalled();
  });
  it('rechecks event-specific permissions after connection and suppresses revoked administrative access', async () => {
    const a = socket('socket-A', 12, 'session-A');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    userFindUnique.mockResolvedValue({
      id: 12,
      isActive: true,
      roles: [
        {
          role: {
            permissions: [{ name: 'node:read' }, { name: 'system:read' }],
          },
        },
      ],
    });
    await expect(
      gateway.changeContext(a.client, { audience: 'ADMIN' }),
    ).resolves.toEqual({ accepted: true });
    const payload = {
      content:
        'tyravex:system:v1:' +
        JSON.stringify({
          event: 'nodeOffline',
          resourceId: 'node-1',
          resourceName: 'Node',
        }),
      audience: 'ADMIN',
    };
    await gateway.sendToUser(12, payload);
    expect(
      a.emit.mock.calls.filter(([event]) => event === 'notification'),
    ).toHaveLength(1);
    a.emit.mockClear();
    userFindUnique.mockResolvedValue({
      id: 12,
      isActive: true,
      roles: [{ role: { permissions: [{ name: 'system:read' }] } }],
    });
    await gateway.sendToUser(12, payload);
    expect(a.emit).not.toHaveBeenCalled();
    expect(a.disconnect).not.toHaveBeenCalled();
    await gateway.changeContext(a.client, { audience: 'PERSONAL' });
    await gateway.sendToUser(12, {
      content: 'Personal account notice',
      audience: 'PERSONAL',
    });
    expect(
      a.emit.mock.calls.filter(([event]) => event === 'notification'),
    ).toHaveLength(1);
  });
  it('keeps toast delivery independent of hiding events from the panel inbox', async () => {
    const prefs = createDefaultNotificationPreferences();
    prefs.channels.panel = false;
    gateway = new NotificationsGateway(
      {
        session: { findUnique: sessionFindUnique },
        user: { findUnique: userFindUnique },
      } as unknown as PrismaService,
      undefined,
      {
        get: jest.fn().mockResolvedValue(prefs),
      } as unknown as NotificationPreferencesService,
    );
    const a = socket('socket-A', 12, 'session-A');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    await gateway.sendToUser(12, { content: 'Personal' });
    expect(a.emit).toHaveBeenCalledWith(
      'notification',
      expect.objectContaining({
        delivery: {
          panel: false,
          toast: true,
          sound: false,
          options: {
            hideContent: false,
            hideServiceName: false,
            hideTechnicalDetails: false,
            sound: { tone: 'soft', volume: 35 },
            quietHours: {
              enabled: false,
              start: '22:00',
              end: '07:00',
              days: [1, 2, 3, 4, 5, 6, 7],
              timeZone: 'UTC',
            },
          },
        },
      }),
    );
  });
  it('disconnects an idle-expired session instead of delivering background notifications', async () => {
    const a = socket('socket-A', 12, 'session-A');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    userFindUnique.mockResolvedValue({ id: 12, sessionIdleMinutes: 15 });
    sessionFindUnique.mockResolvedValue({
      ...session(12, 'session-A'),
      lastActivityAt: new Date(Date.now() - 16 * 60000),
    });
    await gateway.sendToUser(12, { content: 'Private' });
    expect(a.emit).not.toHaveBeenCalled();
    expect(a.disconnect).toHaveBeenCalledWith(true);
  });

  it('does not deliver if the session belongs to another user at send time', async () => {
    const a = socket('socket-A', 12, 'session-A');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    sessionFindUnique.mockResolvedValueOnce(session(13, 'session-A'));
    await gateway.sendToUser(12, { content: 'Private' });
    expect(a.emit).not.toHaveBeenCalled();
    expect(a.disconnect).toHaveBeenCalledWith(true);
  });

  it('fails closed when the session lookup throws during delivery', async () => {
    const a = socket('socket-A', 12, 'session-A');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    sessionFindUnique.mockRejectedValueOnce(new Error('Database unavailable'));
    await gateway.sendToUser(12, { content: 'Private' });
    expect(a.emit).not.toHaveBeenCalled();
    expect(a.disconnect).toHaveBeenCalledWith(true);
  });

  it('does not deliver to a disconnected socket', async () => {
    const a = socket('socket-A', 12, 'session-A');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    Object.defineProperty(a.client, 'connected', {
      value: false,
      configurable: true,
    });
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    await gateway.sendToUser(12, { content: 'Private' });
    expect(a.emit).not.toHaveBeenCalled();
    expect(a.disconnect).toHaveBeenCalledWith(true);
  });

  it('removes socket delivery tracking after disconnect', async () => {
    const a = socket('socket-A', 12, 'session-A');
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    gateway.handleDisconnect(a.client);
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    sessionFindUnique.mockClear();
    await gateway.sendToUser(12, { content: 'Private' });
    expect(a.emit).not.toHaveBeenCalled();
    expect(sessionFindUnique).not.toHaveBeenCalled();
  });
  it('sends only a content-free invalidation to the other panel and checks context changes against fresh grants', async () => {
    const a = socket('socket-A', 12, 'session-A');
    userFindUnique.mockResolvedValue({
      id: 12,
      isActive: true,
      roles: [{ role: { permissions: [{ name: 'node:read' }] } }],
    });
    await gateway.handleConnection(a.client);
    a.emit.mockClear();
    gateway.server = {
      sockets: { sockets: new Map([[a.client.id, a.client]]) },
    } as unknown as typeof gateway.server;
    const payload = {
      content: 'Private node failure',
      audience: 'ADMIN',
      category: 'INFRASTRUCTURE',
      severity: 'critical',
      eventKey: 'nodeOffline',
    };
    await gateway.sendToUser(12, payload);
    expect(a.emit).toHaveBeenCalledWith('notifications:changed');
    expect(a.emit.mock.calls.some(([event]) => event === 'notification')).toBe(
      false,
    );
    await expect(
      gateway.changeContext(a.client, { audience: 'ADMIN', userId: 13 }),
    ).resolves.toEqual({ accepted: false });
    await expect(
      gateway.changeContext(a.client, { audience: 'ADMIN' }),
    ).resolves.toEqual({ accepted: true });
    a.emit.mockClear();
    await gateway.sendToUser(12, payload);
    expect(a.emit).toHaveBeenCalledWith('notification', payload);
    userFindUnique.mockResolvedValue({ id: 12, isActive: true, roles: [] });
    await expect(
      gateway.changeContext(a.client, { audience: 'ADMIN' }),
    ).resolves.toEqual({ accepted: false });
    a.emit.mockClear();
    await gateway.sendToUser(12, payload);
    expect(a.emit).not.toHaveBeenCalled();
    await gateway.invalidate(12, true);
    expect(a.emit).toHaveBeenCalledWith('notifications:authorization');
  });
});
