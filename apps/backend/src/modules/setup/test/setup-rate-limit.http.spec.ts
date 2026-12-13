import { Controller, Get, UseGuards } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { basename, dirname, join } from 'node:path';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import type { Server } from 'node:http';
import { SetupGuard } from '../setup.guard';

@Controller('setup-test')
@UseGuards(SetupGuard)
class GuardedReadiness {
  @Get()
  readiness() {
    return { ready: true };
  }
}

describe('setup token errors over HTTP without a database', () => {
  const directory = mkdtempSync(join(tmpdir(), 'tyravex-setup-retry-test-'));
  const token = 'ab'.repeat(32);
  const previous = process.env.TYRAVEX_SETUP_TOKEN_FILE;
  let app: INestApplication<Server>;
  beforeAll(async () => {
    process.env.TYRAVEX_SETUP_TOKEN_FILE = join(directory, 'setup-token');
    writeFileSync(process.env.TYRAVEX_SETUP_TOKEN_FILE, token, { mode: 0o600 });
    const module = await Test.createTestingModule({
      controllers: [GuardedReadiness],
      providers: [SetupGuard],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>({
      logger: false,
    });
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    if (previous === undefined) delete process.env.TYRAVEX_SETUP_TOKEN_FILE;
    else process.env.TYRAVEX_SETUP_TOKEN_FILE = previous;
    const resolved = realpathSync(directory);
    if (
      dirname(resolved) !== realpathSync(tmpdir()) ||
      !basename(resolved).startsWith('tyravex-setup-retry-test-')
    )
      throw new Error('Unsafe test cleanup');
    rmSync(resolved, { recursive: true, force: true });
  });
  it('keeps 401 distinct from 429 and returns a matching Retry-After header and JSON duration', async () => {
    const server = app.getHttpServer();
    const invalid = await request(server)
      .get('/setup-test')
      .set('X-Tyravex-Setup-Token', 'cd'.repeat(32))
      .expect(401);
    expect(invalid.body as unknown).toMatchObject({
      message: 'SETUP_TOKEN_REQUIRED',
    });
    expect(invalid.headers['retry-after']).toBeUndefined();
    for (let count = 0; count < 11; count++) {
      await request(server)
        .get('/setup-test')
        .set('X-Tyravex-Setup-Token', token)
        .expect(200);
    }
    const limited = await request(server)
      .get('/setup-test')
      .set('X-Tyravex-Setup-Token', token)
      .expect(429);
    const retryAfterSeconds = Number(limited.headers['retry-after']);
    expect(limited.body as unknown).toMatchObject({
      message: 'SETUP_RATE_LIMITED',
      retryAfterSeconds,
    });
    expect(retryAfterSeconds).toBeGreaterThan(0);
    expect(retryAfterSeconds).toBeLessThanOrEqual(60);
    expect(JSON.stringify(limited.body)).not.toContain(token);
  });
});
