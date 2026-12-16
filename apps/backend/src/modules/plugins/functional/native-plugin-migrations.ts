import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import type { NativePluginDefinition } from './native-plugin-definition';

/** Schema identifiers come only from the compiled registry, never from installer request bodies. */
export async function applyNativePluginMigrations(
  tx: Prisma.TransactionClient,
  definition: NativePluginDefinition,
) {
  const { manifest, initialMigration } = definition;
  if (
    !/^plugin_[a-z][a-z0-9_]*$/.test(manifest.database.schema) ||
    initialMigration.length < 3
  )
    throw new Error('Invalid host native migration definition');
  for (const sql of initialMigration.slice(0, 2))
    await tx.$executeRawUnsafe(sql);
  const registry = Prisma.raw(`${manifest.database.schema}.migrations`);
  const id = '001_initial';
  // Applied migrations are immutable: append a migration instead of rewriting an installed schema history.
  const checksum = createHash('sha256')
    .update(initialMigration.join('\n'))
    .digest('hex');
  const applied = await tx.$queryRaw<Array<{ checksum: string }>>(
    Prisma.sql`SELECT checksum FROM ${registry} WHERE id=${id}`,
  );
  if (applied.length && applied[0].checksum !== checksum)
    throw new ConflictException('PLUGIN_MIGRATION_CHANGED');
  if (!applied.length) {
    for (const sql of initialMigration.slice(2))
      await tx.$executeRawUnsafe(sql);
    await tx.$executeRaw(
      Prisma.sql`INSERT INTO ${registry} (id,checksum) VALUES (${id},${checksum})`,
    );
  }
  await definition.migrate?.(tx);
}
