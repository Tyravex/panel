import { Body, Controller, Post, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { workspaceBodyParser } from '../workspace-body-parser';
@Controller()
class ParserFixture {
  @Post('services/example/workspace/command') command(
    @Body() body: { contentBase64: string },
  ) {
    return { size: body.contentBase64.length };
  }
  @Post('auth/login') login() {
    return { ok: true };
  }
}
describe('Scoped workspace JSON limit', () => {
  let app: INestApplication<import('node:http').Server>;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ParserFixture],
    }).compile();
    app = module.createNestApplication();
    app.use(workspaceBodyParser);
    await app.init();
  });
  afterAll(() => app.close());
  it('accepts file editor bodies larger than the default JSON limit', async () => {
    const body = { contentBase64: 'a'.repeat(200000) };
    const result = await request(app.getHttpServer())
      .post('/services/example/workspace/command')
      .send(body)
      .expect(201);
    expect((result.body as Record<string, unknown>).size).toBe(200000);
  });
  it('keeps the default small body limit on unrelated routes', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ data: 'a'.repeat(200000) })
      .expect(413);
  });
});
