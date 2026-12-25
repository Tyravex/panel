import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceProjectFilesController } from '../files/service-project-files.controller';
import { ServiceProjectFilesService } from '../files/service-project-files.service';

describe('Owner project file HTTP boundaries', () => {
  let app: INestApplication<import('node:http').Server>;
  const files = { get: jest.fn(), change: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceProjectFilesController],
      providers: [{ provide: ServiceProjectFilesService, useValue: files }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(ctx: ExecutionContext) {
          const req = ctx
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >();
          if (req.headers['x-owner'] !== '7') throw new UnauthorizedException();
          req.user = { id: 7 };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    files.get.mockResolvedValue({ files: [] });
    files.change.mockResolvedValue({ files: [] });
  });
  it('requires authentication and scopes metadata reads to the current owner', async () => {
    await request(app.getHttpServer())
      .get('/services/service-1/project-files')
      .expect(401);
    await request(app.getHttpServer())
      .get('/services/service-1/project-files')
      .set('x-owner', '7')
      .expect(200);
    expect(files.get).toHaveBeenCalledWith(7, 'service-1');
  });
  it('receives multipart content without accepting a forged actor or uncontrolled metadata', async () => {
    await request(app.getHttpServer())
      .post('/services/service-1/project-files/upload')
      .set('x-owner', '7')
      .field('path', 'index.js')
      .field('expectedUpdatedAt', '2026-11-16T10:00:00.000Z')
      .attach('file', Buffer.from('console.log(1)'), 'index.js')
      .expect((response) => {
        if (response.status !== 201)
          throw new Error(JSON.stringify(response.body));
      })
      .expect(201);
    expect(files.change).toHaveBeenCalledWith(
      7,
      'service-1',
      'index.js',
      '2026-11-16T10:00:00.000Z',
      Buffer.from('console.log(1)'),
    );
    files.change.mockClear();
    await request(app.getHttpServer())
      .post('/services/service-1/project-files/remove')
      .set('x-owner', '7')
      .send({
        path: 'index.js',
        expectedUpdatedAt: '2026-11-16T10:00:00.000Z',
        userId: 99,
      })
      .expect(400);
    expect(files.change).not.toHaveBeenCalled();
  });
});
