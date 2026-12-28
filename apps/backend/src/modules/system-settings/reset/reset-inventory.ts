import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { PanelResetSelection } from '@shared/types';
import { PANEL_RESET_GROUPS } from '@shared/types';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';
import { resetPluginInventory } from './reset-plugins';
import {
  RESET_KNOWN_TABLES,
  RESET_ALWAYS_TABLES,
  RESET_TABLE_GROUPS,
  retainedTables,
  resetTableSql,
  type ResetForeignKey,
} from './reset-catalog';

export type ResetDb = Prisma.TransactionClient;
export async function resetInventory(
  db: ResetDb,
  selection: PanelResetSelection,
) {
  const names = await db.$queryRaw<
    { name: string }[]
  >`SELECT CASE WHEN schemaname='public' THEN tablename ELSE schemaname||'.'||tablename END AS name FROM pg_tables WHERE schemaname IN ('public','tyravex_legacy_hosting') ORDER BY 1`;
  const edges = await db.$queryRaw<
    ResetForeignKey[]
  >`SELECT CASE WHEN n.nspname='public' THEN c.relname ELSE n.nspname||'.'||c.relname END AS child, CASE WHEN pn.nspname='public' THEN p.relname ELSE pn.nspname||'.'||p.relname END AS parent, k.confdeltype::text AS "onDelete" FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_class p ON p.oid=k.confrelid JOIN pg_namespace pn ON pn.oid=p.relnamespace WHERE k.contype='f' AND n.nspname IN ('public','tyravex_legacy_hosting') ORDER BY 1,2,3`;
  const blockers: string[] = [];
  if (names.some(({ name }) => !RESET_KNOWN_TABLES.has(name)))
    blockers.push('RESET_UNKNOWN_SCHEMA');
  const retained = retainedTables(selection.mode, selection.keep, edges);
  const tables: {
    name: string;
    count: number;
    retained: boolean;
    ownerOnly?: boolean;
  }[] = [];
  for (const { name } of names) {
    if (!RESET_KNOWN_TABLES.has(name) || RESET_ALWAYS_TABLES.includes(name))
      continue;
    // Identifiers come exclusively from the reviewed table allowlist.
    const rows = await db.$queryRaw<{ count: bigint }[]>(
      Prisma.sql`SELECT count(*) AS count FROM ${Prisma.raw(resetTableSql(name))}`,
    );
    tables.push({
      name,
      count: Number(rows[0].count),
      retained: retained.has(name),
    });
  }
  if (!retained.has('Service')) {
    const unsafe = await db.service.count({
      where: {
        OR: [
          { nodeId: { not: null } },
          { installStatus: { not: 'DRAFT' } },
          { jobs: { some: {} } },
          { databases: { some: {} } },
          { domains: { some: {} } },
          { workspaceOperations: { some: {} } },
          { softwareOperations: { some: {} } },
        ],
      },
    });
    if (unsafe) blockers.push('RESET_REMOTE_RESOURCES');
    if (!unsafe && (await db.agentCommand.count()))
      blockers.push('RESET_REMOTE_RESOURCES');
  }
  const plugins = await resetPluginInventory(db, retained.has('Plugin'));
  blockers.push(...plugins.blockers);
  const active = await db.job.count({
    where: { status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] } },
  });
  const commands = await db.agentCommand.count({
    where: { status: { in: ['PREPARED', 'SENT', 'ACCEPTED', 'UNKNOWN'] } },
  });
  const tasks = await db.systemTask.count({
    where: {
      kind: { not: 'PANEL_RESET' },
      status: { in: ['PENDING', 'RUNNING'] },
    },
  });
  const software = await db.serviceSoftwareOperation.count({
    where: {
      OR: [
        { status: { in: ['EXECUTING', 'UNKNOWN'] } },
        { status: 'FAILED', phase: 'RECOVERY_REQUIRED' },
      ],
    },
  });
  if (active || commands || tasks || software)
    blockers.push('RESET_ACTIVE_OPERATIONS');
  if (
    names.some((table) => table.name === 'NodeAgentUpdateOperation') &&
    (await db.nodeAgentUpdateOperation.count({
      where: { status: { in: ['PENDING', 'RUNNING', 'UNKNOWN'] } },
    }))
  )
    blockers.push('RESET_ACTIVE_OPERATIONS');
  const workspace = await db.serviceWorkspaceOperation.count({
    where: {
      operation: { notIn: [...WORKSPACE_READS] },
      status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
    },
  });
  if (workspace && !blockers.includes('RESET_ACTIVE_OPERATIONS'))
    blockers.push('RESET_ACTIVE_OPERATIONS');
  if (names.some((table) => table.name === 'ServiceDatabaseOperation')) {
    const [activeDatabase] = await db.$queryRaw<
      Array<{ count: number }>
    >`SELECT count(*)::int AS count FROM "ServiceDatabaseOperation" WHERE "status" IN ('QUEUED','RUNNING','UNKNOWN')`;
    if (activeDatabase.count) blockers.push('RESET_ACTIVE_OPERATIONS');
  }
  if (
    names.some((table) => table.name === 'ServiceTransfer') &&
    (await db.serviceTransfer.count({
      where: { status: { in: ['QUEUED', 'RUNNING', 'UNKNOWN'] } },
    }))
  )
    blockers.push('RESET_ACTIVE_OPERATIONS');
  const keepOtherAccounts =
    selection.mode === 'selective' &&
    (selection.keep.includes('accounts') ||
      retained.has('Plugin') ||
      tables.some(
        (table) =>
          table.retained &&
          table.count > 0 &&
          !RESET_TABLE_GROUPS.accounts.includes(table.name) &&
          edges.some(
            (edge) => edge.child === table.name && edge.parent === 'User',
          ),
      ));
  if (selection.mode === 'selective' && !keepOtherAccounts)
    tables
      .filter((table) =>
        [
          'User',
          'UserRole',
          'UserMfa',
          'AccountApiKey',
          'AccountSshKey',
          'NotificationPreference',
        ].includes(table.name),
      )
      .forEach((table) => {
        table.ownerOnly = true;
      });
  const effectiveKeep = PANEL_RESET_GROUPS.filter(
    (group) =>
      (group !== 'accounts' || keepOtherAccounts) &&
      RESET_TABLE_GROUPS[group].every((name) => retained.has(name)),
  );
  // Volatile telemetry and session activity do not invalidate a reviewed data selection.
  const canonicalSelection = {
    mode: selection.mode,
    keep: PANEL_RESET_GROUPS.filter((group) => selection.keep.includes(group)),
  };
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        selection: canonicalSelection,
        tables: tables.filter(
          (t) =>
            (!t.retained || t.ownerOnly) &&
            ![
              'Session',
              'AuthenticationChallenge',
              'AccountEmailChange',
              'AdminAuditLog',
              'Notification',
            ].includes(t.name),
        ),
        edges,
        plugins: plugins.fingerprint,
      }),
    )
    .digest('hex');
  return {
    tables,
    edges,
    retained,
    effectiveKeep,
    keepOtherAccounts,
    blockers,
    fingerprint,
    plugins,
  };
}
