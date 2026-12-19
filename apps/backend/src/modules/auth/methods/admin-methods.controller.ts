import { MethodsNoStoreInterceptor } from './methods-no-store.interceptor';
import { assertMethodOrigin } from './method-policy';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { MethodSettingsService } from './method-settings.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { SensitiveActionsService } from '../security/sensitive-actions.service';
import { MfaService } from '../security/mfa.service';
import { fields, type ActorRequest } from './method-input';
@Controller('admin/authentication-methods')
@UseGuards(JwtAuthGuard)
@UseInterceptors(MethodsNoStoreInterceptor)
export class AdminMethodsController {
  constructor(
    private readonly settings: MethodSettingsService,
    private readonly plugins: PluginRuntimeService,
    private readonly sensitive: SensitiveActionsService,
    private readonly mfa: MfaService,
  ) {}
  private permission(req: ActorRequest, write = false) {
    if (
      !req.user.permissions.includes(
        write ? 'security:manage' : 'security:read',
      )
    )
      throw new ForbiddenException();
  }
  @Get()
  async read(@Req() req: ActorRequest) {
    this.permission(req);
    const providers = await this.plugins.authenticationProviders();
    return {
      settings: await this.settings.read(),
      providers: await Promise.all(
        providers.map(async (item) => ({
          id: item.id,
          name: item.provider.name,
          ...(await item.provider.configuration()),
        })),
      ),
    };
  }
  @Patch()
  async save(@Req() req: ActorRequest, @Body() input: unknown) {
    this.permission(req, true);
    assertMethodOrigin(req);
    const body = fields(input, [
      'enabled',
      'version',
      'confirmationPassword',
      'code',
    ]);
    await this.sensitive.verifyPassword(req.user.id, body.confirmationPassword);
    await this.mfa.verifySensitiveAction(req.user.id, body.code);
    return this.settings.save(req.user.id, body.enabled, body.version);
  }
  @Patch('providers/:id')
  async provider(
    @Param('id') id: string,
    @Req() req: ActorRequest,
    @Body() input: unknown,
  ) {
    this.permission(req, true);
    assertMethodOrigin(req);
    const body = fields(input, [
      'enabled',
      'clientId',
      'clientSecret',
      'revision',
      'confirmationPassword',
      'code',
    ]);
    await this.sensitive.verifyPassword(req.user.id, body.confirmationPassword);
    await this.mfa.verifySensitiveAction(req.user.id, body.code);
    const item = (await this.plugins.authenticationProviders()).find(
      (item) => item.id === id,
    );
    if (!item) throw new BadRequestException('LOGIN_PROVIDER_UNAVAILABLE');
    await item.provider.configure(
      {
        enabled: body.enabled as boolean,
        clientId: body.clientId as string,
        clientSecret: body.clientSecret as string | undefined,
        revision: body.revision as number,
      },
      req.user.id,
    );
    return { success: true };
  }
}
