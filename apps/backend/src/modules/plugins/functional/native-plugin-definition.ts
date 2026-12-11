import type { Prisma } from '@prisma/client';
import type { FunctionalPluginManifest } from '@shared/types';

/** Host-reviewed definitions, never executable code or SQL obtained from a marketplace response. */
export interface NativePluginDefinition {
  manifest: FunctionalPluginManifest;
  initialMigration: readonly string[];
  requireCompiledVersion?: boolean;
  migrate?(tx: Prisma.TransactionClient): Promise<void>;
  afterInstall?(tx: Prisma.TransactionClient): Promise<void>;
  onDisable?(tx: Prisma.TransactionClient): Promise<void>;
  beforeUninstall?(tx: Prisma.TransactionClient): Promise<void>;
  removeData(tx: Prisma.TransactionClient): Promise<void>;
}
