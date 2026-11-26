import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AccountRecoveryService } from './account-recovery.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';

@Controller('auth')
export class AccountRecoveryController {
  constructor(private readonly recovery: AccountRecoveryService) {}
  @Post('password-reset')
  request(@Body() body: { email?: unknown }) {
    return this.recovery.requestReset(body?.email);
  }
  @Post('password-reset/complete')
  complete(
    @Body()
    body: {
      userId?: unknown;
      token?: unknown;
      newPassword?: unknown;
      code?: unknown;
    },
  ) {
    return this.recovery.complete(
      body?.userId,
      body?.token,
      'PASSWORD_RESET',
      body?.newPassword,
      body?.code,
    );
  }
  @Post('email-verification')
  verify(@Body() body: { userId?: unknown; token?: unknown }) {
    return this.recovery.complete(body?.userId, body?.token, 'EMAIL_VERIFY');
  }
}
@Controller('user/security/email')
@UseGuards(JwtAuthGuard)
export class EmailVerificationController {
  constructor(
    private readonly recovery: AccountRecoveryService,
    private readonly prisma: PrismaService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async status(@Req() request: { user: { id: number } }) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: request.user.id },
      select: { emailVerifiedAt: true },
    });
    return { verified: !!user.emailVerifiedAt };
  }
  @Post()
  request(
    @Req() request: { user: { id: number } },
    @Body() body: { confirmationPassword?: unknown },
  ) {
    return this.recovery.requestVerification(
      request.user.id,
      body?.confirmationPassword,
    );
  }
}
