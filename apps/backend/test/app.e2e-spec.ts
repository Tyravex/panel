import { testMatch } from '@/common/test/matchers';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from './../src/app.module';

describe('Status API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /status returns application status', async () => {
    const response = await request(app.getHttpServer())
      .get('/status')
      .expect(200);

    expect(response.body).toEqual({
      status: testMatch.stringMatching(/^(ok|degraded)$/),
      uptime: testMatch.any(Number),
      database: {
        status: testMatch.stringMatching(/^(ok|fail)$/),
        latency_ms: testMatch.any(Number),
      },
      cache: {
        status: testMatch.stringMatching(/^(ok|fail|disabled)$/),
        latency_ms: testMatch.any(Number),
      },
    });
  });

  it('GET /status/health returns health details', async () => {
    const response = await request(app.getHttpServer())
      .get('/status/health')
      .expect(200);

    expect(response.body).toEqual({
      healthy: testMatch.any(Boolean),
      details: {
        status: testMatch.stringMatching(/^(ok|degraded)$/),
        uptime: testMatch.any(Number),
        database: testMatch.any(Object),
        cache: testMatch.any(Object),
      },
    });

    const body = response.body as {
      healthy: boolean;
      details: { status: string };
    };
    expect(body.healthy).toBe(body.details.status === 'ok');
  });
});
