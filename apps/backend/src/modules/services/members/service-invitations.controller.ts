import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  IsArray,
  IsIn,
  IsString,
  ArrayUnique,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SERVICE_PERMISSIONS, type UserDTO } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceMembersService } from './service-members.service';
class InviteServiceMemberDto {
  @IsString() @MinLength(1) @MaxLength(100) username!: string;
  @IsArray()
  @ArrayUnique()
  @IsIn([...SERVICE_PERMISSIONS], { each: true })
  permissions!: string[];
}
@Controller('services')
@UseGuards(JwtAuthGuard)
export class ServiceInvitationsController {
  constructor(private readonly members: ServiceMembersService) {}
  @Get('invitations/pending') pending(@Request() req: { user: UserDTO }) {
    return this.members.invitations(req.user.id);
  }
  @Post('invitations/:invitationId/accept') accept(
    @Request() req: { user: UserDTO },
    @Param('invitationId') id: string,
  ) {
    return this.members.accept(req.user.id, id);
  }
  @Post('invitations/:invitationId/decline') decline(
    @Request() req: { user: UserDTO },
    @Param('invitationId') id: string,
  ) {
    return this.members.decline(req.user.id, id);
  }
  @Get(':id/invitations') list(
    @Request() req: { user: UserDTO },
    @Param('id') id: string,
  ) {
    return this.members.invitations(req.user.id, id);
  }
  @Post(':id/invitations') invite(
    @Request() req: { user: UserDTO },
    @Param('id') id: string,
    @Body() dto: InviteServiceMemberDto,
  ) {
    return this.members.invite(req.user.id, id, dto.username, dto.permissions);
  }
  @Delete(':id/invitations/:invitationId') revoke(
    @Request() req: { user: UserDTO },
    @Param('id') id: string,
    @Param('invitationId') invitationId: string,
  ) {
    return this.members.revoke(req.user.id, id, invitationId);
  }
}
