import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import {
  HytaleAuthorizationService,
  hytalePurpose,
} from './hytale-authorization.service';

@Controller('services/:id/hytale/authorization')
@UseGuards(JwtAuthGuard)
export class HytaleAuthorizationController {
  constructor(private readonly service: HytaleAuthorizationService) {}
  @Get() @Header('Cache-Control', 'no-store') status(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return this.service.status(req.user.id, id);
  }
  @Post('server/profile') @Header('Cache-Control', 'no-store') select(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => key !== 'uuid')
    )
      throw new BadRequestException('HYTALE_PROFILE_INVALID');
    return this.service.selectProfile(
      req.user.id,
      id,
      (body as { uuid?: unknown }).uuid,
    );
  }
  @Post(':purpose/begin') @Header('Cache-Control', 'no-store') begin(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Param('purpose') purpose: string,
  ) {
    return this.service.begin(req.user.id, id, hytalePurpose(purpose));
  }
  @Post(':purpose/poll') @Header('Cache-Control', 'no-store') poll(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Param('purpose') purpose: string,
  ) {
    return this.service.poll(req.user.id, id, hytalePurpose(purpose));
  }
  @Delete(':purpose') @Header('Cache-Control', 'no-store') disconnect(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Param('purpose') purpose: string,
  ) {
    return this.service.disconnect(req.user.id, id, hytalePurpose(purpose));
  }
}
