import { Test } from '@nestjs/testing';
import type { INestApplication, ExecutionContext } from '@nestjs/common';
import request from 'supertest';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { ArtworkController } from '../artwork.controller';
import { ArtworkService } from '../artwork.service';
describe('Artwork HTTP authorization', () => {
  let app: INestApplication<import('node:http').Server>;
  let actor: { id: number; permissions: string[] } | null;
  const service = {
    library: jest.fn(),
    upload: jest.fn(),
    save: jest.fn(),
    forService: jest.fn(),
    forUser: jest.fn(),
    select: jest.fn(),
    image: jest.fn(),
    adminImageForService: jest.fn(),
    removeAsset: jest.fn(),
    removeChoice: jest.fn(),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ArtworkController],
      providers: [{ provide: ArtworkService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (!actor) return false;
          context.switchToHttp().getRequest<{ user: typeof actor }>().user =
            actor;
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    actor = { id: 42, permissions: [] };
  });
  afterAll(() => app.close());
  it('blocks ordinary users from library uploads and assignments', async () => {
    await request(app.getHttpServer()).get('/admin/artwork').expect(403);
    await request(app.getHttpServer())
      .post('/admin/artwork/assets')
      .send('image')
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/artwork/choices')
      .send({})
      .expect(403);
    expect(service.upload).not.toHaveBeenCalled();
    expect(service.save).not.toHaveBeenCalled();
  });
  it('uses the JWT owner when selecting service artwork', async () => {
    service.select.mockResolvedValue({});
    await request(app.getHttpServer())
      .patch('/services/owned/artwork')
      .send({ choiceId: null })
      .expect(200);
    expect(service.select).toHaveBeenCalledWith('owned', 42, {
      choiceId: null,
    });
  });
  it('keeps library read permission separate from editing', async () => {
    actor!.permissions = ['settings:read'];
    service.library.mockResolvedValue({});
    await request(app.getHttpServer()).get('/admin/artwork').expect(200);
    await request(app.getHttpServer())
      .patch('/admin/artwork/choices/id')
      .send({})
      .expect(403);
  });
  it('blocks anonymous asset reads', async () => {
    actor = null;
    await request(app.getHttpServer()).get('/artwork/assets/id').expect(403);
    expect(service.image).not.toHaveBeenCalled();
  });
  it('protects image removal with settings management permission', async () => {
    actor = { id: 7, permissions: ['settings:read'] };
    await request(app.getHttpServer())
      .delete('/admin/artwork/assets/asset')
      .expect(403);
    expect(service.removeAsset).not.toHaveBeenCalled();
    actor.permissions.push('settings:manage');
    service.removeAsset.mockResolvedValue({ removed: true });
    await request(app.getHttpServer())
      .delete('/admin/artwork/assets/asset')
      .expect(200);
    expect(service.removeAsset).toHaveBeenCalledWith('asset', 7);
  });
  it('does not grant administrative image scope to ordinary users', async () => {
    service.image.mockResolvedValue(Buffer.from('image'));
    await request(app.getHttpServer()).get('/artwork/assets/id').expect(200);
    expect(service.image).toHaveBeenCalledWith('id', 42, false, false);
  });
  it('requires settings management to remove assignments', async () => {
    const removal = jest
      .spyOn(service, 'removeChoice')
      .mockResolvedValue({ removed: true });
    actor = { id: 7, permissions: ['settings:read'] };
    await request(app.getHttpServer())
      .delete('/admin/artwork/choices/source')
      .expect(403);
    expect(removal).not.toHaveBeenCalled();
    actor.permissions.push('settings:manage');
    await request(app.getHttpServer())
      .delete('/admin/artwork/choices/source')
      .expect(200);
    expect(removal).toHaveBeenCalledWith('source', 7);
  });
});
