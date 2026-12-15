import {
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
import { AccountCredentialStore } from './account-credential.store';
import { AccountCredentialsService } from './account-credentials.service';
@Controller('user/security/credentials')
@UseGuards(JwtAuthGuard)
export class AccountCredentialsController {
  constructor(
    private readonly store: AccountCredentialStore,
    private readonly service: AccountCredentialsService,
  ) {}
  @Get('services') @Header('Cache-Control', 'no-store') choices(
    @Req() r: { user: { id: number } },
  ) {
    return this.service.serviceChoices(r.user.id);
  }
  @Get('api-keys') @Header('Cache-Control', 'no-store') api(
    @Req() r: { user: { id: number } },
  ) {
    return this.store.apiKeys(r.user.id);
  }
  @Get('ssh-keys') @Header('Cache-Control', 'no-store') ssh(
    @Req() r: { user: { id: number } },
  ) {
    return this.store.sshKeys(r.user.id);
  }
  @Post('api-keys') @Header('Cache-Control', 'no-store') createApi(
    @Req() r: { user: { id: number } },
    @Body() input: unknown,
  ) {
    return this.service.createApi(r.user.id, input);
  }
  @Post('ssh-keys') @Header('Cache-Control', 'no-store') createSsh(
    @Req() r: { user: { id: number } },
    @Body() input: unknown,
  ) {
    return this.service.createSsh(r.user.id, input);
  }
  @Delete('api-keys/:id') revokeApi(
    @Req() r: { user: { id: number } },
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.service.revoke(r.user.id, id, input, 'api');
  }
  @Delete('ssh-keys/:id') revokeSsh(
    @Req() r: { user: { id: number } },
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.service.revoke(r.user.id, id, input, 'ssh');
  }
}
