import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { AvatarController } from '../avatar.controller';
import { AvatarService } from '../avatar.service';
import { avatarBodyParser } from '../avatar-body-parser';
describe('avatar HTTP ownership', () => {
  let app: INestApplication<import('node:http').Server>;
  const service = {
    upload: jest.fn().mockResolvedValue({ id: 7, avatar: 'normalized' }),
    remove: jest.fn().mockResolvedValue({ id: 7, avatar: null }),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AvatarController],
      providers: [{ provide: AvatarService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >();
          if (req.headers['x-user'] !== '7') throw new UnauthorizedException();
          req.user = { id: 7 };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.use(avatarBodyParser);
    await app.init();
  });
  afterAll(() => app.close());
  it('requires authentication and passes only the authenticated owner to upload/remove', async () => {
    await request(app.getHttpServer())
      .post('/user/avatar')
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(401);
    await request(app.getHttpServer())
      .post('/user/avatar')
      .set('x-user', '7')
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(201);
    expect(service.upload).toHaveBeenCalledWith(7, Buffer.from('image'));
    await request(app.getHttpServer())
      .delete('/user/avatar')
      .set('x-user', '7')
      .expect(200);
    expect(service.remove).toHaveBeenCalledWith(7);
  });
});
