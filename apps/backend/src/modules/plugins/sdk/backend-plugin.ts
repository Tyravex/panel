import type { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NativePluginDefinition } from '../functional/native-plugin-definition';

export interface PluginRoleBinding {
  roleId: string;
  pluginId: string;
  pluginStatus: 'INSTALLED' | 'DISABLED';
}

/** Opaque provider data is interpreted only by the owning plugin. */
export interface DelegatedWorkspaceAccess {
  providerId: string;
  data: Record<string, unknown>;
  ownerId?: number;
  auditVersion?: number;
}
export interface StoredDelegatedWorkspaceAccess extends DelegatedWorkspaceAccess {
  ownerId: number;
}
export interface WorkspaceAuthorizationProvider {
  restoreLegacy?(
    envelope: Record<string, string>,
  ): StoredDelegatedWorkspaceAccess | undefined;
  lock(tx: Prisma.TransactionClient, auditOnly?: boolean): Promise<unknown>;
  authorize(
    tx: Prisma.TransactionClient,
    actorId: number,
    serviceId: string,
    operation: string,
    args: Record<string, unknown>,
    access: DelegatedWorkspaceAccess,
    record: boolean,
    requestId?: string,
  ): Promise<unknown>;
  finish(
    tx: Prisma.TransactionClient,
    requestId: string,
    outcome: 'SUCCEEDED' | 'FAILED' | 'UNKNOWN',
    error?: unknown,
  ): Promise<unknown>;
  projectionPermissions(access: DelegatedWorkspaceAccess): readonly string[];
}
export interface PluginUsersPageInput<T extends { id: number }> {
  query: Readonly<Record<string, unknown>>;
  page: number;
  limit: number;
  search: string;
  status?: string;
  permissions: readonly string[];
  loadUsers(tx: Prisma.TransactionClient, ids: number[]): Promise<T[]>;
}
export interface PluginUsersPage<T extends { id: number }> {
  items: T[];
  total: number;
  metadata?: Record<string, unknown>;
}
export interface BackendPluginHooks {
  /** Authentication is authoritative and fail-closed; never run it through optional enrichment. */
  authentication?: AuthenticationProvider;
  /** Availability is advisory only. Host RBAC and explicit recipient consent remain authoritative. */
  notifications?: {
    channel: 'discord';
    availableFor(
      userIds: readonly number[],
      audience: 'PERSONAL' | 'ADMIN',
    ): Promise<readonly number[]>;
  };
  loginSuccess?(userId: number, at: Date): Promise<void>;
  users?: {
    queryKeys: readonly string[];
    fields: readonly string[];
    metadataFields: readonly string[];
    validate?(
      query: Readonly<Record<string, unknown>>,
      permissions: readonly string[],
    ): void;
    page<T extends { id: number }>(
      input: PluginUsersPageInput<T>,
    ): Promise<PluginUsersPage<T> | null>;
    detail(
      userId: number,
      permissions: readonly string[],
    ): Promise<Record<string, unknown> | null>;
  };
  workspace?: WorkspaceAuthorizationProvider;
}
export interface ExternalIdentityProof {
  subject: string;
  label: string;
}
export interface AuthenticationProvider {
  name: string;
  configuration(
    tx?: Prisma.TransactionClient,
  ): Promise<import('@shared/types').OAuthProviderConfiguration>;
  configure(
    input: {
      enabled: boolean;
      clientId: string;
      clientSecret?: string;
      revision: number;
    },
    actorId: number,
  ): Promise<void>;
  authorize(input: {
    state: string;
    verifier: string;
    nonce: string;
    redirectUri: string;
  }): Promise<string>;
  verify(input: {
    state: string;
    verifier: string;
    nonce: string;
    redirectUri: string;
    code: string;
    issuer?: string;
  }): Promise<ExternalIdentityProof>;
}
export interface BackendPluginEntry {
  definition: NativePluginDefinition;
  hooks?(host: { prisma: PrismaService }): BackendPluginHooks;
  roleBindings?(tx: Prisma.TransactionClient): Promise<PluginRoleBinding[]>;
}
