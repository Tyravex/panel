import type { Server } from 'node:http';
import {
  ExecutionContext,
  ForbiddenException,
  type INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { DatabaseWorkspaceController } from '../operations/database-workspace.controller';
import { DatabaseWorkspaceService } from '../operations/database-workspace.service';
import { DatabaseUploadGuard } from '../operations/database-upload.guard';
import { DatabaseAdmission } from '../operations/database-admission';
import type { DatabaseActorRequest } from '../operations/database-workspace.http';

describe('Database workspace HTTP admission and scopes', () => {
  let app: INestApplication;
  const workspace = {
    access: jest.fn(),
    requireReady: jest.fn(),
    view: jest.fn(),
    upload: jest.fn(),
    enqueue: jest.fn(),
    admission: new DatabaseAdmission(),
  };
  const base = '/services/service/databases/database/workspace';
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DatabaseWorkspaceController],
      providers: [
        DatabaseUploadGuard,
        { provide: DatabaseWorkspaceService, useValue: workspace },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<DatabaseActorRequest>();
          if (!req.headers['x-actor']) throw new UnauthorizedException();
          req.user = { id: Number(req.headers['x-actor']) };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    workspace.view.mockResolvedValue({ state: 'ready' });
    workspace.upload.mockResolvedValue({ id: 'uploaded' });
  });
  it('requires authentication and marks successful metadata as non-cacheable', async () => {
    await request(app.getHttpServer() as Server)
      .get(base)
      .expect(401);
    await request(app.getHttpServer() as Server)
      .get(base)
      .set('x-actor', '7')
      .expect('Cache-Control', 'no-store')
      .expect(200);
    expect(workspace.view).toHaveBeenCalledWith(
      7,
      'service',
      'database',
      false,
    );
    await request(app.getHttpServer() as Server)
      .get('/admin' + base)
      .set('x-actor', '7')
      .expect(200);
    expect(workspace.view).toHaveBeenLastCalledWith(
      7,
      'service',
      'database',
      true,
    );
  });
  it('rejects unauthorized uploads before parsing or accepting archive bytes', async () => {
    workspace.access.mockRejectedValue(new ForbiddenException());
    await request(app.getHttpServer() as Server)
      .post(base + '/upload')
      .set('x-actor', '7')
      .attach('file', Buffer.from('not-an-archive'), 'input.dump')
      .expect(403);
    expect(workspace.upload).not.toHaveBeenCalled();
    expect(workspace.requireReady).not.toHaveBeenCalled();
  });
  it('releases the upload slot even when multipart validation rejects extra fields', async () => {
    await request(app.getHttpServer() as Server)
      .post(base + '/upload')
      .set('x-actor', '7')
      .field('administrative', 'true')
      .attach('file', Buffer.from('PGDMP'), 'input.dump')
      .expect(400);
    await request(app.getHttpServer() as Server)
      .post(base + '/upload')
      .set('x-actor', '7')
      .attach('file', Buffer.from('PGDMP'), 'input.dump')
      .expect(201);
    expect(workspace.upload).toHaveBeenCalledWith(
      7,
      'service',
      'database',
      false,
      Buffer.from('PGDMP'),
    );
  });
  it('does not accept prototype keys or arbitrary operation kinds', async () => {
    for (const kind of ['constructor', 'DELETE', 'toString'])
      await request(app.getHttpServer() as Server)
        .post(base + '/operations/' + kind)
        .set('x-actor', '7')
        .send({})
        .expect(400);
    expect(workspace.enqueue).not.toHaveBeenCalled();
  });
  it('bounds concurrent expensive reads and releases each lease idempotently', () => {
    const admission = new DatabaseAdmission();
    const release = admission.enter('actor-1');
    expect(() => admission.enter('actor-1')).toThrow('DATABASE_BUSY');
    const rest = [2, 3, 4].map((id) => admission.enter(String(id)));
    expect(() => admission.enter('actor-5')).toThrow('DATABASE_BUSY');
    release();
    release();
    const next = admission.enter('actor-5');
    next();
    rest.forEach((done) => done());
    expect(() => admission.enter('actor-1')).not.toThrow();
  });
});
