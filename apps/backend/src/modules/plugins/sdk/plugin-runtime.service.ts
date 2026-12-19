import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  Optional,
  HttpException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { backendPlugins } from '@/plugins/generated';
import type {
  BackendPluginEntry,
  BackendPluginHooks,
  DelegatedWorkspaceAccess,
  PluginUsersPageInput,
  StoredDelegatedWorkspaceAccess,
} from './backend-plugin';
import type { Prisma } from '@prisma/client';
import { pluginHostCompatibility } from './plugin-host-compatibility';
import { acceptedNativePluginVersions } from '../functional/native-plugin-version';

export const BACKEND_PLUGIN_ENTRIES = Symbol('BACKEND_PLUGIN_ENTRIES');

/** Optional enrichment is bounded; authorization and audit providers always fail closed. */
@Injectable()
export class PluginRuntimeService {
  private readonly hooks: Array<{ id: string; hooks: BackendPluginHooks }>;
  private readonly logger = new Logger(PluginRuntimeService.name);
  private readonly lastWarnings = new Map<string, number>();
  private readonly pending = new Map<string, number>();
  private readonly fieldOwners = new Map<string, string>();
  private readonly definitions: readonly BackendPluginEntry[];
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(BACKEND_PLUGIN_ENTRIES)
    entries: readonly BackendPluginEntry[] = backendPlugins,
  ) {
    this.definitions = entries;
    this.hooks = entries.flatMap((entry) => {
      if (
        !pluginHostCompatibility(entry.definition.manifest.compatibility)
          .compatible
      )
        return [];
      try {
        return entry.hooks
          ? [
              {
                id: entry.definition.manifest.id,
                hooks: entry.hooks({ prisma }),
              },
            ]
          : [];
      } catch (error) {
        this.warnUnavailable(entry.definition.manifest.id, 'initialize', error);
        return [];
      }
    });
    for (const { id, hooks } of this.hooks)
      for (const field of [
        ...(hooks.users?.fields ?? []),
        ...(hooks.users?.metadataFields ?? []),
      ])
        if (!this.fieldOwners.has(field)) this.fieldOwners.set(field, id);
  }
  async authenticationProviders(tx: Prisma.TransactionClient = this.prisma) {
    const active = await tx.plugin.findMany({
      where: { status: 'INSTALLED', type: 'INTEGRATION' },
      select: { id: true, version: true, storagePath: true },
    });
    return this.hooks.flatMap((entry) => {
      const definition = this.definitions.find(
        (item) => item.definition.manifest.id === entry.id,
      )?.definition.manifest;
      return entry.hooks.authentication &&
        definition &&
        active.some(
          (row) =>
            row.id === entry.id &&
            row.storagePath === `native/${entry.id}` &&
            acceptedNativePluginVersions(definition).includes(row.version),
        )
        ? [{ id: entry.id, provider: entry.hooks.authentication }]
        : [];
    });
  }
  private warnUnavailable(pluginId: string, hook: string, error: unknown) {
    const key = `${pluginId}:${hook}`;
    const previous = this.lastWarnings.get(key);
    if (previous !== undefined && Date.now() - previous < 60_000) return;
    this.lastWarnings.set(key, Date.now());
    // Exceptions may contain SQL parameters or webhook secrets. Emit only known diagnostic codes.
    const code =
      error instanceof Error && error.message === 'OPTIONAL_PLUGIN_TIMEOUT'
        ? 'OPTIONAL_PLUGIN_TIMEOUT'
        : error instanceof HttpException &&
            ['SECURITY_KEY_REQUIRED', 'SECURITY_SECRET_UNAVAILABLE'].includes(
              error.message,
            )
          ? error.message
          : error &&
              typeof error === 'object' &&
              'code' in error &&
              typeof error.code === 'string' &&
              /^(?:P\d{4}|\d{5})$/.test(error.code)
            ? error.code
            : 'PLUGIN_HOOK_FAILED';
    this.logger.warn({
      event: 'optional_plugin_hook_unavailable',
      pluginId,
      hook,
      code,
    });
  }
  private async optional<T>(
    key: string,
    work: () => Promise<T>,
    timeout: number,
  ): Promise<T | null> {
    // A timed-out promise may still be pending; bound actual unfinished work, not only waiters.
    if ((this.pending.get(key) ?? 0) >= 4) return null;
    this.pending.set(key, (this.pending.get(key) ?? 0) + 1);
    const operation = Promise.resolve()
      .then(work)
      .finally(() => {
        const count = (this.pending.get(key) ?? 1) - 1;
        if (count) this.pending.set(key, count);
        else this.pending.delete(key);
      });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('OPTIONAL_PLUGIN_TIMEOUT')),
            timeout,
          );
        }),
      ]);
    } catch (error) {
      const separator = key.lastIndexOf(':');
      this.warnUnavailable(
        key.slice(0, separator),
        key.slice(separator + 1),
        error,
      );
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  async loginSuccess(userId: number, at: Date) {
    await Promise.all(
      this.hooks.flatMap(({ id, hooks }) =>
        hooks.loginSuccess
          ? [
              this.optional(
                `${id}:login`,
                () => hooks.loginSuccess!(userId, at),
                2000,
              ),
            ]
          : [],
      ),
    );
  }
  async notificationChannelAvailability(
    userIds: readonly number[],
    audience: 'PERSONAL' | 'ADMIN',
  ) {
    const ids = [...new Set(userIds)]
      .filter((id) => Number.isSafeInteger(id) && id > 0)
      .slice(0, 200);
    const result = new Set<number>();
    if (!ids.length) return result;
    const active = await this.prisma.plugin.findMany({
      where: { status: 'INSTALLED', type: 'INTEGRATION' },
      select: { id: true, version: true, storagePath: true },
    });
    for (const entry of this.hooks) {
      const provider = entry.hooks.notifications;
      const definition = backendPlugins.find(
        (plugin) => plugin.definition.manifest.id === entry.id,
      )?.definition.manifest;
      if (
        !provider ||
        provider.channel !== 'discord' ||
        !definition ||
        !active.some(
          (row) =>
            row.id === entry.id &&
            row.storagePath === `native/${entry.id}` &&
            acceptedNativePluginVersions(definition).includes(row.version),
        )
      )
        continue;
      const available = await this.optional(
        `${entry.id}:notification-availability`,
        () => provider.availableFor(ids, audience),
        1500,
      );
      if (Array.isArray(available))
        for (const id of available)
          if (typeof id === 'number' && ids.includes(id)) result.add(id);
    }
    return result;
  }
  private fields(
    id: string,
    value: unknown,
    allowed: readonly string[],
    reserved: ReadonlySet<string> = new Set(),
  ) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result: Record<string, unknown> = {};
    let bytes = 0;
    for (const [key, field] of Object.entries(value)) {
      if (
        !allowed.includes(key) ||
        this.fieldOwners.get(key) !== id ||
        reserved.has(key) ||
        [
          '__proto__',
          'prototype',
          'constructor',
          'id',
          'username',
          'email',
          'roles',
          'permissions',
          'isActive',
          'password',
          'firstName',
          'lastName',
          'avatar',
          'language',
          '_count',
          'createdAt',
          'updatedAt',
          'items',
          'total',
          'page',
          'pages',
          'limit',
        ].includes(key)
      )
        continue;
      try {
        const encoded = JSON.stringify(field);
        if (
          encoded !== undefined &&
          encoded.length <= 16384 &&
          bytes + encoded.length <= 65536
        ) {
          result[key] = JSON.parse(encoded) as unknown;
          bytes += encoded.length;
        }
      } catch {
        /* Invalid optional metadata is omitted. */
      }
      if (Object.keys(result).length >= 32) break;
    }
    return result;
  }
  async usersPage<T extends { id: number }>(input: PluginUsersPageInput<T>) {
    const keys = Object.keys(input.query);
    const supported = new Set(
      this.hooks.flatMap(({ hooks }) => hooks.users?.queryKeys ?? []),
    );
    if (keys.some((key) => !supported.has(key)))
      throw new BadRequestException('UNSUPPORTED_USER_QUERY');
    const candidates = this.hooks.filter(
      ({ hooks }) =>
        hooks.users &&
        (!keys.length ||
          keys.some((key) => hooks.users!.queryKeys.includes(key))),
    );
    if (keys.length && candidates.length > 1)
      throw new BadRequestException('PLUGIN_USER_QUERY_CONFLICT');
    for (const { id, hooks } of candidates) {
      if (!hooks.users) continue;
      const requested = keys.some((key) =>
        hooks.users!.queryKeys.includes(key),
      );
      if (requested) hooks.users.validate?.(input.query, input.permissions);
      const loaded = new Map<number, T>();
      const result = await this.optional(
        `${id}:users`,
        async () => {
          if (!requested)
            hooks.users!.validate?.(input.query, input.permissions);
          return hooks.users!.page({
            ...input,
            loadUsers: async (tx, ids) => {
              const users = await input.loadUsers(tx, ids);
              for (const user of users)
                loaded.set(user.id, structuredClone(user));
              return users;
            },
          });
        },
        5500,
      );
      if (
        result &&
        Number.isSafeInteger(result.total) &&
        result.total >= 0 &&
        Array.isArray(result.items) &&
        result.items.length <= input.limit
      ) {
        const items = result.items.flatMap((item) => {
          const original = loaded.get(item.id);
          return original
            ? [
                {
                  ...original,
                  ...this.fields(
                    id,
                    item,
                    hooks.users!.fields,
                    new Set(Object.keys(original)),
                  ),
                },
              ]
            : [];
        });
        return {
          items,
          total: result.total,
          metadata: this.fields(
            id,
            result.metadata,
            hooks.users.metadataFields,
          ),
        };
      }
      if (requested)
        throw new ForbiddenException('PLUGIN_USER_QUERY_UNAVAILABLE');
    }
    return null;
  }
  async userDetail(userId: number, permissions: readonly string[]) {
    const fields: Record<string, unknown> = {};
    for (const { id, hooks } of this.hooks)
      if (hooks.users)
        Object.assign(
          fields,
          this.fields(
            id,
            await this.optional(
              `${id}:detail`,
              () => hooks.users!.detail(userId, permissions),
              5500,
            ),
            hooks.users.fields,
          ),
        );
    return fields;
  }
  private provider(access: DelegatedWorkspaceAccess) {
    const provider = this.hooks.find(({ id }) => id === access.providerId)
      ?.hooks.workspace;
    if (!provider)
      throw new ForbiddenException('PLUGIN_WORKSPACE_PROVIDER_UNAVAILABLE');
    return provider;
  }
  private async security<T>(work: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        Promise.resolve().then(work),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new ForbiddenException('PLUGIN_WORKSPACE_PROVIDER_TIMEOUT'),
              ),
            5000,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  restoreWorkspace(
    envelope: Record<string, string>,
  ): StoredDelegatedWorkspaceAccess | undefined {
    if (envelope.extension) {
      const access = JSON.parse(
        envelope.extension,
      ) as StoredDelegatedWorkspaceAccess;
      if (
        !access ||
        typeof access.providerId !== 'string' ||
        !access.data ||
        typeof access.data !== 'object' ||
        Array.isArray(access.data) ||
        !Number.isSafeInteger(access.ownerId) ||
        access.ownerId <= 0
      )
        throw new ForbiddenException('PLUGIN_WORKSPACE_CONTEXT_INVALID');
      this.provider(access);
      return access;
    }
    for (const { hooks } of this.hooks) {
      const access = hooks.workspace?.restoreLegacy?.(envelope);
      if (access) return access;
    }
    if (
      Object.keys(envelope).some((key) => key !== 'access' && key !== 'payload')
    )
      throw new ForbiddenException('PLUGIN_WORKSPACE_PROVIDER_UNAVAILABLE');
    return undefined;
  }
  lockWorkspace(
    tx: Prisma.TransactionClient,
    access: DelegatedWorkspaceAccess,
    auditOnly = false,
  ) {
    return this.security(() => this.provider(access).lock(tx, auditOnly));
  }
  authorizeWorkspace(
    tx: Prisma.TransactionClient,
    actorId: number,
    serviceId: string,
    operation: string,
    args: Record<string, unknown>,
    access: DelegatedWorkspaceAccess,
    record: boolean,
    requestId?: string,
  ) {
    return this.security(() =>
      this.provider(access).authorize(
        tx,
        actorId,
        serviceId,
        operation,
        args,
        access,
        record,
        requestId,
      ),
    );
  }
  finishWorkspace(
    tx: Prisma.TransactionClient,
    access: DelegatedWorkspaceAccess,
    requestId: string,
    outcome: 'SUCCEEDED' | 'FAILED' | 'UNKNOWN',
    error?: unknown,
  ) {
    return this.security(() =>
      this.provider(access).finish(tx, requestId, outcome, error),
    );
  }
  workspaceProjection(access: DelegatedWorkspaceAccess) {
    return this.provider(access).projectionPermissions(access);
  }
}
