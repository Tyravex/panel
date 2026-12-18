import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import {
  Optional,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from '@/prisma/prisma.service';
import {
  canReadNotificationMetadata,
  canReadAdministrativeNotifications,
  normalizeNotificationMetadata,
  notificationEventEnabled,
  notificationChannelEnabled,
  type NotificationAudience,
} from '@shared/types';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { NotificationPreferencesService } from './notification-preferences.service';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { notificationClientPayload } from './notification-access';
import { authorizeNotificationSocket } from './realtime/notification-socket-session';
import { onNotificationsInvalidated } from './realtime/notification-events';
import { notificationSocketOrigin } from './realtime/notification-origin';
import { notificationTestChannel } from './delivery/test-channel';
import { NotificationRecipientAccessService } from './access/notification-recipient-access.service';

@WebSocketGateway({
  cors: { origin: notificationSocketOrigin, credentials: true },
})
export class NotificationsGateway
  implements
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnModuleInit,
    OnModuleDestroy
{
  @WebSocketServer() server?: Server;
  private readonly users = new Map<number, Set<string>>();
  private readonly socketSessions = new Map<string, string>();
  private readonly contexts = new Map<string, NotificationAudience>();
  private unsubscribe?: () => void;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configuration?: ConfigurationRepository,
    @Optional() private readonly preferences?: NotificationPreferencesService,
    @Optional()
    private readonly recipientAccess?: NotificationRecipientAccessService,
  ) {}

  onModuleInit() {
    this.unsubscribe = onNotificationsInvalidated(
      ({ userId, authorization }) => {
        for (const id of userId === undefined ? this.users.keys() : [userId])
          void this.invalidate(id, authorization);
      },
    );
  }
  onModuleDestroy() {
    this.unsubscribe?.();
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const auth = this.getAuth(client);
      if (!auth) throw new Error('Socket authentication required');
      const permissions = await authorizeNotificationSocket(
        this.prisma,
        this.configuration,
        client,
        auth.userId,
        auth.sessionId,
      );
      const audience: unknown =
        client.handshake.auth?.notificationAudience ?? 'PERSONAL';
      if (
        !['PERSONAL', 'ADMIN'].includes(audience as string) ||
        (audience === 'ADMIN' &&
          !canReadAdministrativeNotifications(permissions))
      )
        throw new Error('Socket notification scope denied');
      const sockets = this.users.get(auth.userId) ?? new Set<string>();
      sockets.add(client.id);
      this.users.set(auth.userId, sockets);
      this.socketSessions.set(client.id, auth.sessionId);
      this.contexts.set(client.id, audience as NotificationAudience);
      client.emit?.('notifications:ready');
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.forgetSocket(client.id);
  }

  private forgetSocket(socketId: string): void {
    this.socketSessions.delete(socketId);
    this.contexts.delete(socketId);
    for (const [userId, sockets] of this.users) {
      sockets.delete(socketId);
      if (!sockets.size) this.users.delete(userId);
    }
  }

  @SubscribeMessage('notifications:context')
  async changeContext(
    @ConnectedSocket() client: Socket,
    @MessageBody() input: unknown,
  ) {
    const userId = [...this.users].find(([, sockets]) =>
      sockets.has(client.id),
    )?.[0];
    const sessionId = this.socketSessions.get(client.id);
    if (
      !userId ||
      !sessionId ||
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).length !== 1
    )
      return { accepted: false };
    const audience = (input as { audience?: unknown }).audience;
    if (audience !== 'PERSONAL' && audience !== 'ADMIN')
      return { accepted: false };
    try {
      const permissions = await authorizeNotificationSocket(
        this.prisma,
        this.configuration,
        client,
        userId,
        sessionId,
      );
      if (
        audience === 'ADMIN' &&
        !canReadAdministrativeNotifications(permissions)
      )
        return { accepted: false };
      this.contexts.set(client.id, audience);
      return { accepted: true };
    } catch {
      client.disconnect(true);
      this.handleDisconnect(client);
      return { accepted: false };
    }
  }

  /** Content-free invalidations reconcile every session without pushing the other panel's list. */
  async invalidate(userId: number, authorization = false) {
    if (!this.server) return;
    for (const socketId of [...(this.users.get(userId) ?? [])]) {
      const socket = this.server.sockets.sockets.get(socketId);
      const sessionId = this.socketSessions.get(socketId);
      if (!socket || !sessionId) {
        this.forgetSocket(socketId);
        continue;
      }
      try {
        await authorizeNotificationSocket(
          this.prisma,
          this.configuration,
          socket,
          userId,
          sessionId,
        );
        if (socket.connected)
          socket.emit(
            authorization
              ? 'notifications:authorization'
              : 'notifications:changed',
          );
      } catch {
        socket.disconnect(true);
        this.handleDisconnect(socket);
      }
    }
  }

  async sendToUser(userId: number, payload: unknown): Promise<void> {
    const metadata = normalizeNotificationMetadata(payload);
    if (!this.server) return;
    for (const socketId of [...(this.users.get(userId) ?? [])]) {
      const socket = this.server.sockets.sockets.get(socketId);
      const sessionId = this.socketSessions.get(socketId);
      if (!socket || !socket.connected || !sessionId) {
        this.forgetSocket(socketId);
        if (socket) {
          socket.disconnect(true);
          this.handleDisconnect(socket);
        }
        continue;
      }
      try {
        const permissions = await authorizeNotificationSocket(
          this.prisma,
          this.configuration,
          socket,
          userId,
          sessionId,
        );
        if (!canReadNotificationMetadata(metadata, permissions)) continue;
        if (
          this.recipientAccess &&
          !(await this.recipientAccess.canRead(userId, payload, permissions))
        )
          continue;
        if (
          metadata.resourceType === 'SERVICE' &&
          metadata.resourceId &&
          !(
            metadata.audience === 'ADMIN' &&
            permissions.includes('service:read:any')
          )
        ) {
          try {
            await resolveServiceAccess(
              this.prisma,
              userId,
              metadata.resourceId,
              'service:view',
            );
          } catch {
            continue;
          }
        }
        socket.emit('notifications:changed');
        if (this.contexts.get(socketId) !== metadata.audience) continue;
        if (this.preferences) {
          const prefs =
            metadata.audience === 'ADMIN'
              ? await this.preferences.get(userId, 'ADMIN')
              : metadata.resourceType === 'SERVICE' && metadata.resourceId
                ? (
                    await this.preferences.resolveForService(
                      userId,
                      metadata.resourceId,
                    )
                  ).resolved
                : await this.preferences.get(userId);
          const testChannel = notificationTestChannel(payload);
          const enabled =
            !!testChannel || notificationEventEnabled(prefs, metadata);
          const policy = testChannel
            ? null
            : await this.preferences.deliveryPolicy?.(metadata, prefs);
          if (
            (!policy && !enabled) ||
            !(
              testChannel ||
              policy?.channels.panel ||
              prefs.channels.panel ||
              prefs.channels.toast ||
              prefs.channels.sound
            )
          )
            continue;
          socket.emit('notification', {
            ...notificationClientPayload(
              typeof payload === 'object' && payload !== null ? payload : {},
            ),
            ...metadata,
            delivery: {
              panel: testChannel
                ? true
                : (policy?.channels.panel ??
                  notificationChannelEnabled(prefs, metadata, 'panel')),
              toast: testChannel
                ? testChannel === 'toast'
                : (policy?.channels.toast ??
                  notificationChannelEnabled(prefs, metadata, 'toast')),
              sound: testChannel
                ? testChannel === 'sound'
                : (policy?.channels.sound ??
                  notificationChannelEnabled(prefs, metadata, 'sound')),
              options: {
                hideContent: prefs.hideContent,
                hideServiceName: prefs.hideServiceName,
                hideTechnicalDetails: prefs.hideTechnicalDetails,
                sound: prefs.sound,
                quietHours: testChannel
                  ? { ...prefs.quietHours, enabled: false }
                  : prefs.quietHours,
              },
            },
          });
        } else
          socket.emit(
            'notification',
            typeof payload === 'object' && payload !== null
              ? notificationClientPayload(payload)
              : payload,
          );
      } catch {
        socket.disconnect(true);
        this.handleDisconnect(socket);
      }
    }
  }

  disconnectSession(sessionId: string): void {
    if (!this.server) return;
    for (const [socketId, active] of this.socketSessions)
      if (active === sessionId) {
        const socket = this.server.sockets.sockets.get(socketId);
        if (socket) {
          this.handleDisconnect(socket);
          socket.disconnect(true);
        } else this.forgetSocket(socketId);
      }
  }

  private getAuth(
    client: Socket,
  ): { userId: number; sessionId: string } | null {
    const secret = process.env.JWT_SECRET;
    const cookieHeader = client.handshake.headers.cookie;
    if (!secret || !cookieHeader) return null;
    const token = cookieHeader
      .split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith('access_token='))
      ?.slice('access_token='.length);
    if (!token) return null;
    try {
      const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (typeof decoded === 'string' || decoded.tokenType !== 'access')
        return null;
      const userId: unknown = decoded.sub,
        sessionId: unknown = decoded.sid;
      return typeof userId === 'number' &&
        Number.isSafeInteger(userId) &&
        userId > 0 &&
        typeof sessionId === 'string' &&
        sessionId.length
        ? { userId, sessionId }
        : null;
    } catch {
      return null;
    }
  }
}
