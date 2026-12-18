import {
  Controller,
  Body,
  Get,
  Patch,
  Param,
  Query,
  Req,
  UseGuards,
  Optional,
} from '@nestjs/common';
import { NotificationHistoryDto } from './notification-history.dto';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { Request } from 'express';
import { UserDTO } from '@shared/types';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { NotificationSummaryService } from './summary/notification-summary.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(
    private service: NotificationsService,
    @Optional() private readonly summary?: NotificationSummaryService,
  ) {}

  @Get()
  getMy(
    @Req() req: Request & { user: UserDTO },
    @Query() query: NotificationHistoryDto,
  ) {
    return this.service.findForUser(
      req.user.id,
      req.user.permissions,
      query.audience ?? 'personal',
    );
  }

  @Get('summary')
  counts(@Req() req: Request & { user: UserDTO }) {
    if (!this.summary) throw new Error('Notification summary is unavailable');
    return this.summary.get(req.user.id, req.user.permissions);
  }

  @Get('history')
  history(
    @Req() req: Request & { user: UserDTO },
    @Query() query: NotificationHistoryDto,
  ) {
    return this.service.history(req.user.id, query, req.user.permissions);
  }

  @Patch('read-all')
  @UseGuards(CookieMutationOriginGuard)
  markAll(@Req() req: Request & { user: UserDTO }) {
    return this.service.markAllAsRead(req.user.id, req.user.permissions);
  }

  @Patch('read-batch')
  @UseGuards(CookieMutationOriginGuard)
  batch(@Req() req: Request & { user: UserDTO }, @Body() input: unknown) {
    return this.service.markBatch(req.user.id, input, req.user.permissions);
  }

  @Patch('unread-batch')
  @UseGuards(CookieMutationOriginGuard)
  unreadBatch(@Req() req: Request & { user: UserDTO }, @Body() input: unknown) {
    return this.service.markBatch(
      req.user.id,
      input,
      req.user.permissions,
      false,
    );
  }

  @Patch(':id/read')
  @UseGuards(CookieMutationOriginGuard)
  mark(@Param('id') id: string, @Req() req: Request & { user: UserDTO }) {
    return this.service.markAsRead(
      Number(id),
      req.user.id,
      req.user.permissions,
    );
  }
}
