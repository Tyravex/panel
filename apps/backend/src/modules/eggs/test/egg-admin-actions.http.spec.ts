import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { AdminEggsController } from '../admin-eggs.controller';
import { EggsService } from '../eggs.service';
import { EggRepositorySyncService } from '../egg-repository-sync.service';

describe('Egg import activation and deletion authorization', () => {
  let app: INestApplication<import('node:http').Server>;
  let permissions: string[];
  const remove = jest.fn().mockResolvedValue({ removed: true });
  const sync = jest.fn().mockResolvedValue({ imported: 1, skipped: 0 });
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminEggsController],
      providers: [
        { provide: EggsService, useValue: { remove } },
        { provide: EggRepositorySyncService, useValue: { sync } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: import('@nestjs/common').ExecutionContext) => {
          context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >().user = { id: 7, permissions };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    permissions = [];
  });
  afterAll(() => app.close());
  it('blocks deletion by a read-only administrator', async () => {
    permissions = ['egg:read'];
    await request(app.getHttpServer()).delete('/admin/eggs/egg').expect(403);
    expect(remove).not.toHaveBeenCalled();
  });
  it('uses the authenticated actor for deletion', async () => {
    permissions = ['egg:manage'];
    await request(app.getHttpServer()).delete('/admin/eggs/egg').expect(200);
    expect(remove).toHaveBeenCalledWith(7, 'egg');
  });
  it('does not allow import permission to enable an Egg', async () => {
    permissions = ['egg:import', 'egg-repository:sync'];
    await request(app.getHttpServer())
      .post('/admin/eggs/repositories/repo/sync')
      .send({ paths: ['egg.json'], digest: 'digest', enableNew: true })
      .expect(403);
    expect(sync).not.toHaveBeenCalled();
  });
  it('validates and forwards the enabled import option', async () => {
    permissions = ['egg:import', 'egg-repository:sync', 'egg:manage'];
    await request(app.getHttpServer())
      .post('/admin/eggs/repositories/repo/sync')
      .send({ enableNew: 'true' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/admin/eggs/repositories/repo/sync')
      .send({ paths: ['egg.json'], digest: 'digest', enableNew: true })
      .expect(201);
    expect(sync).toHaveBeenCalledWith(
      7,
      'repo',
      ['egg.json'],
      'digest',
      false,
      true,
    );
  });
});
