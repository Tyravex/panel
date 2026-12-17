import {
  Controller,
  Get,
  Patch,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { NotificationHistoryDto } from './notification-history.dto';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { Request } from 'express';
import { UserDTO } from '@shared/types';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private service: NotificationsService) {}

  @Get()
  getMy(@Req() req: Request & { user: UserDTO }) {
    return this.service.findForUser(req.user.id);
  }

  @Get('history')
  history(
    @Req() req: Request & { user: UserDTO },
    @Query() query: NotificationHistoryDto,
  ) {
    return this.service.history(req.user.id, query);
  }

  @Patch('read-all')
  markAll(@Req() req: Request & { user: UserDTO }) {
    return this.service.markAllAsRead(req.user.id);
  }

  @Patch(':id/read')
  mark(@Param('id') id: string, @Req() req: Request & { user: UserDTO }) {
    return this.service.markAsRead(Number(id), req.user.id);
  }
}
