import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PluginCatalogInstallController } from '../plugin-catalog-install.controller';
import { PluginCatalogInstallService } from '../plugin-catalog-install.service';

describe('Catalog installation HTTP permissions and input binding', () => {
  let app: INestApplication<Server>;
  type ActorRequest = { user: { id: number; permissions: string[] } };
  let permissions: string[] | null;
  const install = jest.fn();
  const input = { version: '1.2.14', sha256: 'a'.repeat(64) };
  const endpoint = '/admin/plugins/example.language/catalog-install';
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PluginCatalogInstallController],
      providers: [
        { provide: PluginCatalogInstallService, useValue: { install } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (!permissions) throw new UnauthorizedException();
          context.switchToHttp().getRequest<ActorRequest>().user = {
            id: 42,
            permissions,
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  beforeEach(() => {
    install.mockReset().mockResolvedValue({ id: 'example.language' });
    permissions = ['plugin:read', 'plugin:manage'];
  });
  afterAll(() => app.close());
  it('rejects anonymous installation', async () => {
    permissions = null;
    await request(app.getHttpServer()).post(endpoint).send(input).expect(401);
    expect(install).not.toHaveBeenCalled();
  });
  it.each([['plugin:read'], ['plugin:manage'], []])(
    'requires read and manage together: %j',
    async (...values) => {
      permissions = values;
      await request(app.getHttpServer()).post(endpoint).send(input).expect(403);
      expect(install).not.toHaveBeenCalled();
    },
  );
  it.each([
    { downloadUrl: 'https://example.org/evil.zip' },
    { repositoryId: 'community' },
    { actorId: 99 },
  ])('rejects untrusted selection fields: %j', async (extra) => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({ ...input, ...extra })
      .expect(400);
    expect(install).not.toHaveBeenCalled();
  });
  it('rejects missing or malformed package binding', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({ version: '1.2.14' })
      .expect(400);
    await request(app.getHttpServer())
      .post(endpoint)
      .send({ ...input, sha256: 'invalid' })
      .expect(400);
    expect(install).not.toHaveBeenCalled();
  });
  it('installs only the selected entry and pinned version/hash', async () => {
    await request(app.getHttpServer()).post(endpoint).send(input).expect(201);
    expect(install).toHaveBeenCalledWith('example.language', input);
  });
});
