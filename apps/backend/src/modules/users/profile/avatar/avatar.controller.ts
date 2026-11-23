import { Controller, Delete, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { AvatarService } from './avatar.service';
@Controller('user/avatar')
@UseGuards(JwtAuthGuard)
export class AvatarController {
  constructor(private readonly avatars: AvatarService) {}
  @Post() upload(@Req() req: { user: { id: number }; body: unknown }) {
    return this.avatars.upload(req.user.id, req.body);
  }
  @Delete() remove(@Req() req: { user: { id: number } }) {
    return this.avatars.remove(req.user.id);
  }
}
