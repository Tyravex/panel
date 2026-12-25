import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { PrismaClient } from '@prisma/client';
import { SerialPrismaPg as PrismaPg } from '@/prisma/serial-prisma-pg';
import {
  SERVICE_PERMISSIONS,
  withServicePermissionDependencies,
} from '@shared/types';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { resolveServiceAccess } from '../service-access.service';
import { ServicesService } from '../../services.service';

const url = requireIntegrationDatabase();
describe('Granular service permission migration on temporary PostgreSQL', () => {
  it('adds only prerequisites, keeps bare viewers unchanged and is idempotent', async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      // Session-local shadow tables prevent changing any other test fixture.
      await client.query(
        'CREATE TEMP TABLE "ServiceMember" ("id" TEXT PRIMARY KEY, "permissions" TEXT[] NOT NULL, "updatedAt" TIMESTAMP DEFAULT now()); CREATE TEMP TABLE "ServiceInvitation" ("id" TEXT PRIMARY KEY, "permissions" TEXT[] NOT NULL, "acceptedAt" TIMESTAMP);',
      );
      for (const [id, permissions] of [
        ['basic', ['service:view']],
        [
          'writer',
          [
            'service:view',
            'service:minecraft:manage',
            'service:settings:update',
          ],
        ],
        ['secret', ['service:view', 'service:files:secrets']],
      ] as const)
        await client.query(
          'INSERT INTO "ServiceMember" ("id", "permissions") VALUES ($1,$2)',
          [id, permissions],
        );
      await client.query(
        'INSERT INTO "ServiceInvitation" VALUES ($1,$2,NULL),($3,$2,now())',
        ['pending', ['service:view', 'service:appearance:manage'], 'accepted'],
      );
      const sql = readFileSync(
        resolve(
          process.cwd(),
          'prisma/migrations/20261203010000_service_permission_prerequisites/migration.sql',
        ),
        'utf8',
      );
      await client.query(sql);
      const members = await client.query<{ id: string; permissions: string[] }>(
        'SELECT "id", "permissions" FROM "ServiceMember" ORDER BY "id"',
      );
      expect(
        members.rows.find((row) => row.id === 'basic')?.permissions,
      ).toEqual(['service:view']);
      expect(
        members.rows.find((row) => row.id === 'secret')?.permissions,
      ).toEqual(['service:view', 'service:files:secrets']);
      const writer = members.rows.find(
        (row) => row.id === 'writer',
      )!.permissions;
      expect([...writer].sort()).toEqual(
        withServicePermissionDependencies([
          'service:view',
          'service:minecraft:manage',
          'service:settings:update',
        ]).sort(),
      );
      expect(writer).not.toContain('service:appearance:manage');
      expect(writer).not.toContain('service:domains:manage');
      expect(writer).not.toContain('service:files:secrets');
      const invites = await client.query<{ id: string; permissions: string[] }>(
        'SELECT "id", "permissions" FROM "ServiceInvitation" ORDER BY "id"',
      );
      expect(
        invites.rows.find((row) => row.id === 'pending')?.permissions,
      ).toContain('service:appearance:view');
      expect(
        invites.rows.find((row) => row.id === 'accepted')?.permissions,
      ).not.toContain('service:appearance:view');
      await client.query(sql);
      expect(
        (
          await client.query(
            'SELECT "id", "permissions" FROM "ServiceMember" ORDER BY "id"',
          )
        ).rows,
      ).toEqual(members.rows);
    } finally {
      await client.end();
    }
  });
});

describe('Basic service viewers on real PostgreSQL', () => {
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  const prefix = `split-${randomUUID()}`;
  let owner = 0,
    viewer = 0,
    service = '',
    category = '';
  beforeAll(async () => {
    for (const name of ['owner', 'viewer']) {
      const user = await db.user.create({
        data: {
          username: `${prefix}-${name}`,
          email: `${prefix}-${name}@example.invalid`,
          password: 'test-only',
        },
      });
      if (name === 'owner') owner = user.id;
      else viewer = user.id;
    }
    category = (
      await db.serviceCategory.create({ data: { key: prefix, name: prefix } })
    ).id;
    service = (
      await db.service.create({
        data: {
          name: prefix,
          categoryId: category,
          userId: owner,
          memoryMb: 512,
          cpuPercent: 100,
          diskMb: 1024,
          description: 'Private description',
          installStatus: 'INSTALLED',
        },
      })
    ).id;
    await db.serviceMember.create({
      data: {
        serviceId: service,
        userId: viewer,
        permissions: ['service:view'],
      },
    });
  });
  afterAll(async () => {
    if (service) await db.service.deleteMany({ where: { id: service } });
    if (category)
      await db.serviceCategory.deleteMany({ where: { id: category } });
    await db.user.deleteMany({
      where: { id: { in: [owner, viewer].filter(Boolean) } },
    });
    await db.$disconnect();
  });
  it('does not expose resources, network, descriptions, software or graphics through the summary', async () => {
    const result = await new ServicesService(db as never).getUserService(
      service,
      viewer,
    );
    expect(result.name).toBe(prefix);
    expect(result.memoryMb).toBeNull();
    expect(result.cpuPercent).toBeNull();
    expect(result.diskMb).toBeNull();
    expect(result.connectionAddress).toBeNull();
    expect(result.description).toBeNull();
    expect(result.egg).toBeNull();
    expect(result.access.permissions).toEqual(['service:view']);
  });
  it('requires an explicit grant for every additional module', async () => {
    for (const permission of SERVICE_PERMISSIONS.filter(
      (key) => key !== 'service:view',
    ))
      await expect(
        resolveServiceAccess(db, viewer, service, permission),
      ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
    const ownerAccess = await resolveServiceAccess(db, owner, service, [
      ...SERVICE_PERMISSIONS,
    ]);
    expect(ownerAccess.permissions).toEqual([...SERVICE_PERMISSIONS]);
  });
});
