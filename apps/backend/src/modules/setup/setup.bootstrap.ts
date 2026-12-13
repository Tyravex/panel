import { NestFactory } from '@nestjs/core';
import { PrismaService } from '@/prisma/prisma.service';
import { getCorsOrigins } from '@/cors-origins';
import { isFreshInstallation } from './setup-state';
import { prepareSetupToken } from './setup-token-file';
import { prepareResetSetup } from '../system-settings/reset/reset-setup';

export async function runFirstSetup(
  port: number,
  bindHost?: string,
): Promise<void> {
  const material = process.env.TYRAVEX_SETUP_TOKEN_MATERIAL;
  delete process.env.TYRAVEX_SETUP_TOKEN_MATERIAL;
  if (
    process.env.TYRAVEX_SETUP_ENABLED !== undefined &&
    !['true', 'false'].includes(process.env.TYRAVEX_SETUP_ENABLED)
  )
    throw new Error('INVALID_SETUP_MODE');
  let resetAuthorized = false;
  const probe = new PrismaService();
  try {
    await probe.$connect();
    if (
      await probe.systemTask.count({
        where: { kind: 'PANEL_RESET', status: 'RESET_RUNNING' },
      })
    ) {
      const peers = await probe.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) AS count FROM pg_stat_activity WHERE datname=current_database() AND backend_type='client backend' AND pid<>pg_backend_pid()`;
      if (Number(peers[0].count)) throw new Error('RESET_ALREADY_ACTIVE');
      await probe.systemTask.updateMany({
        where: { kind: 'PANEL_RESET', status: 'RESET_RUNNING' },
        data: {
          status: 'RESET_FAILED',
          errorCode: 'RESET_INTERRUPTED',
          finishedAt: new Date(),
          result: { phase: 'FAILED' },
        },
      });
    }
    resetAuthorized = await prepareResetSetup(probe);
    if (process.env.TYRAVEX_SETUP_ENABLED !== 'true' && !resetAuthorized)
      return;
    if (!(await isFreshInstallation(probe))) return;
  } finally {
    await probe.$disconnect();
  }
  const code = prepareSetupToken({
    file: process.env.TYRAVEX_SETUP_TOKEN_FILE,
    directory: process.env.TYRAVEX_DATA_DIRECTORY,
    material: resetAuthorized ? undefined : material,
  });
  process.env.TYRAVEX_SETUP_TOKEN_FILE = code.file;
  const { SetupModule } = await import('./setup.module');
  const { SetupService } = await import('./setup.service');
  // Only the minimal setup module runs; workers, plugins and agents start afterwards.
  const app = await NestFactory.create(SetupModule, {
    logger: ['error', 'warn'],
  });
  try {
    await app.init();
    if (!(await isFreshInstallation(app.get(PrismaService)))) return;
    app.enableCors({
      origin: getCorsOrigins(),
      methods: ['GET', 'POST'],
      allowedHeaders: [
        'Content-Type',
        'X-Tyravex-Setup-Token',
        'X-Tyravex-Reset-Receipt',
      ],
    });
    app.enableShutdownHooks();
    if (bindHost) await app.listen(port, bindHost);
    else await app.listen(port);
    console.log('Tyravex first-run setup is ready. Open /setup.');
    console.log(`Installation code: ${code.token}`);
    console.log(`Installation code file: ${code.file}`);
    await app.get(SetupService).finished;
  } finally {
    await app.close();
  }
}
