import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import type { PrismaService } from '@/prisma/prisma.service';
import type { LoadUser } from './load-generator';
import { requireIntegrationDatabase } from '../test-database.guard';

export async function createPerformanceFixtures(
  prisma: PrismaService,
  baseUrl: string,
) {
  if (
    process.env.TYRAVEX_PERFORMANCE_TEST_ACTIVE !== '1' ||
    requireIntegrationDatabase() !== process.env.DATABASE_URL
  )
    throw new Error(
      'Performance fixtures require the disposable database runner.',
    );
  const prefix = `perf_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const password = randomUUID();
  const hash = await bcrypt.hash(password, 10);
  const category = await prisma.serviceCategory.create({
    data: { key: prefix, name: 'Performance fixtures' },
  });
  const role = await prisma.role.create({ data: { name: prefix } });
  const users: LoadUser[] = [];
  for (let index = 0; index < 200; index++) {
    const username = `${prefix}_${index}`;
    const user = await prisma.user.create({
      data: {
        username,
        email: `${username}@example.invalid`,
        password: hash,
        roles: { create: { roleId: role.id } },
      },
    });
    const serviceId = `${prefix}_service_${index}`;
    await prisma.service.createMany({
      data: Array.from({ length: 5 }, (_, number) => ({
        id: number === 0 ? serviceId : `${serviceId}_${number}`,
        userId: user.id,
        categoryId: category.id,
        name: `Fixture service ${number}`,
      })),
    });
    await prisma.notification.createMany({
      data: Array.from({ length: 200 }, (_, number) => ({
        userId: user.id,
        content: `Performance fixture notification ${number}`,
        read: number % 3 !== 0,
        createdAt: new Date(Date.now() - number * 60000),
      })),
    });
    const response = await fetch(new URL('/auth/login', baseUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernameOrEmail: username, password }),
      signal: AbortSignal.timeout(10000),
    });
    const cookie = response.headers
      .getSetCookie()
      .find((value) => value.startsWith('access_token='))
      ?.split(';')[0];
    await response.arrayBuffer();
    if (response.status !== 201 || !cookie)
      throw new Error('Fixture login failed.');
    users.push({ cookie, serviceId });
    if ((index + 1) % 50 === 0)
      console.log(`Prepared ${index + 1}/200 isolated users.`);
  }
  return users;
}
