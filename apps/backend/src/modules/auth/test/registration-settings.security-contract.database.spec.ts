import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { PrismaService } from '@/prisma/prisma.service';
import { RegistrationSecurityHarness } from './helpers/registration-security.harness';

describe('Registration settings - real security contract', () => {
  let harness: RegistrationSecurityHarness;
  const key = 'registrationEnabled';

  beforeAll(async () => {
    harness = new RegistrationSecurityHarness();
    await harness.initialize();
  }, 30000);
  beforeEach(async () => {
    await harness.reset();
  });
  afterAll(async () => {
    await harness?.close();
  });

  const http = () => request(harness.app.getHttpServer());
  const setEnabled = (registrationEnabled: boolean) =>
    http()
      .patch('/admin/registration-settings')
      .set('Cookie', harness.adminCookie)
      .send({ registrationEnabled });

  it('defaults public registration to disabled when no setting exists', async () => {
    expect(
      await harness.db.panelSetting.findUnique({ where: { key } }),
    ).toBeNull();
    await http()
      .get('/auth/registration-settings')
      .expect(200, { enabled: false });
    expect(
      await harness.db.panelSetting.findUnique({ where: { key } }),
    ).toBeNull();
  });

  it('rejects anonymous POST /auth/register while registration is disabled', async () => {
    const data = harness.registration();
    await http().post('/auth/register').send(data).expect(403);
    expect(
      await harness.db.user.findUnique({ where: { username: data.username } }),
    ).toBeNull();
  });

  it('allows valid public registration only when the stored setting is enabled', async () => {
    await setEnabled(true).expect(200);
    const data = harness.registration();
    const response = await http().post('/auth/register').send(data).expect(201);
    const stored = await harness.db.user.findUniqueOrThrow({
      where: { username: data.username },
      include: { roles: true },
    });
    expect(response.body).toMatchObject({
      id: stored.id,
      username: data.username,
      email: data.email,
      permissions: [],
    });
    expect(response.body).not.toHaveProperty('password');
    expect(stored.password).not.toBe(data.password);
    expect(await bcrypt.compare(data.password, stored.password)).toBe(true);
    expect(stored.roles.map((role) => role.roleId)).toEqual([
      harness.defaultRoleId,
    ]);
  });

  it('ignores client-provided flags attempting to bypass the stored setting', async () => {
    const flags = [
      { registrationEnabled: true },
      { enabled: true },
      { isAdmin: true },
      { roles: ['Owner'] },
    ];
    for (const extra of flags) {
      const data = harness.registration();
      await http()
        .post('/auth/register')
        .send({ ...data, ...extra })
        .expect(403);
      expect(
        await harness.db.user.findUnique({
          where: { username: data.username },
        }),
      ).toBeNull();
    }
    await setEnabled(true).expect(200);
    for (const extra of flags) {
      const data = harness.registration();
      await http()
        .post('/auth/register')
        .send({ ...data, ...extra })
        .expect(400);
      expect(
        await harness.db.user.findUnique({
          where: { username: data.username },
        }),
      ).toBeNull();
    }
  });

  it('exposes only a safe registration-enabled boolean to anonymous clients', async () => {
    await harness.db.panelSetting.create({
      data: { key: harness.prefix + 'private', booleanValue: true },
    });
    await setEnabled(true).expect(200);
    const response = await http()
      .get('/auth/registration-settings')
      .expect(200, { enabled: true });
    expect(Object.keys(response.body as object)).toEqual(['enabled']);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('rejects unauthenticated attempts to change the registration setting', async () => {
    await http()
      .patch('/admin/registration-settings')
      .send({ registrationEnabled: true })
      .expect(401);
    await http()
      .patch('/admin/registration-settings')
      .set('Authorization', 'Bearer forged-access-token')
      .send({ registrationEnabled: true })
      .expect(401);
    expect(
      await harness.db.panelSetting.findUnique({ where: { key } }),
    ).toBeNull();
    expect(
      await harness.db.adminAuditLog.count({ where: harness.auditWhere() }),
    ).toBe(0);
  });

  it('rejects authenticated users without user:manage permission', async () => {
    await http()
      .get('/auth/me')
      .set('Cookie', harness.readerCookie)
      .expect(200);
    await http()
      .patch('/admin/registration-settings')
      .set('Cookie', harness.readerCookie)
      .send({ registrationEnabled: true })
      .expect(403);
    expect(
      await harness.db.panelSetting.findUnique({ where: { key } }),
    ).toBeNull();
  });

  it('allows authorized admins to enable and disable registration', async () => {
    await setEnabled(true).expect(200, { registrationEnabled: true });
    expect(
      (await harness.db.panelSetting.findUniqueOrThrow({ where: { key } }))
        .booleanValue,
    ).toBe(true);
    await setEnabled(false).expect(200, { registrationEnabled: false });
    expect(
      (await harness.db.panelSetting.findUniqueOrThrow({ where: { key } }))
        .booleanValue,
    ).toBe(false);
    await http()
      .get('/auth/registration-settings')
      .expect(200, { enabled: false });
  });

  it('rejects non-boolean setting values and unknown write fields', async () => {
    for (const body of [
      {},
      { registrationEnabled: 'true' },
      { registrationEnabled: 1 },
      { registrationEnabled: null },
      { registrationEnabled: true, actorId: 999 },
      { enabled: true },
      [],
    ]) {
      await http()
        .patch('/admin/registration-settings')
        .set('Cookie', harness.adminCookie)
        .send(body)
        .expect(400);
    }
    expect(
      await harness.db.panelSetting.findUnique({ where: { key } }),
    ).toBeNull();
    expect(
      await harness.db.adminAuditLog.count({ where: harness.auditWhere() }),
    ).toBe(0);
  });

  it('persists changes across application restarts', async () => {
    await setEnabled(true).expect(200);
    const oldConnection = harness.app.get(PrismaService);
    await harness.restart();
    expect(harness.app.get(PrismaService)).not.toBe(oldConnection);
    await http()
      .get('/auth/registration-settings')
      .expect(200, { enabled: true });
    await http()
      .get('/admin/registration-settings')
      .set('Cookie', harness.adminCookie)
      .expect(200, { registrationEnabled: true });
    expect(
      (await harness.db.panelSetting.findUniqueOrThrow({ where: { key } }))
        .booleanValue,
    ).toBe(true);
  });

  it('records successful setting changes in the admin audit log', async () => {
    await setEnabled(true).expect(200);
    await setEnabled(true).expect(200);
    await setEnabled(false).expect(200);
    const audit = await harness.db.adminAuditLog.findMany({
      where: harness.auditWhere(),
      orderBy: { createdAt: 'asc' },
    });
    expect(audit).toHaveLength(2);
    expect(audit.map((row) => row.actorId)).toEqual([
      harness.adminId,
      harness.adminId,
    ]);
    expect(audit.map((row) => row.metadata)).toEqual([
      { previous: false, enabled: true },
      { previous: true, enabled: false },
    ]);
    expect(JSON.stringify(audit)).not.toContain(harness.password);
  });

  it('does not alter the independent admin user-creation workflow', async () => {
    const data = harness.registration();
    const response = await http()
      .post('/admin/users')
      .set('Cookie', harness.adminCookie)
      .send(data)
      .expect(201);
    const stored = await harness.db.user.findUniqueOrThrow({
      where: { username: data.username },
    });
    expect((response.body as Record<string, unknown>).id).toBe(stored.id);
    expect(await bcrypt.compare(data.password, stored.password)).toBe(true);
    expect(
      await harness.db.adminAuditLog.findFirst({
        where: {
          actorId: harness.adminId,
          action: 'USER_CREATED',
          targetId: String(stored.id),
        },
      }),
    ).not.toBeNull();
    await http()
      .post('/auth/register')
      .send(harness.registration())
      .expect(403);
    expect(
      await harness.db.panelSetting.findUnique({ where: { key } }),
    ).toBeNull();
  });

  it('fails closed if the registration setting cannot be read', async () => {
    await setEnabled(true).expect(200);
    const data = harness.registration();
    // A real database read failure must not fall back to enabling account creation.
    await harness.db.$executeRawUnsafe(
      'ALTER TABLE "PanelSetting" RENAME TO "_RegistrationContractUnavailable"',
    );
    try {
      await http().post('/auth/register').send(data).expect(500);
      expect(
        await harness.db.user.findUnique({
          where: { username: data.username },
        }),
      ).toBeNull();
    } finally {
      await harness.db.$executeRawUnsafe(
        'ALTER TABLE "_RegistrationContractUnavailable" RENAME TO "PanelSetting"',
      );
    }
    await http()
      .get('/auth/registration-settings')
      .expect(200, { enabled: true });
  });
});
