import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../access/service-access.service';
import { decryptServiceEnvironment } from '../configuration/service-environment.crypto';
import { nativeArchiveRecipe, steamGameRecipe } from '@shared/types';

@Controller('services/:id/game/configuration')
@UseGuards(JwtAuthGuard)
export class GameConfigurationController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() @Header('Cache-Control', 'no-store') async get(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    await resolveServiceAccess(
      this.prisma,
      req.user.id,
      id,
      'service:environment:view',
    );
    const service = await this.prisma.service.findUniqueOrThrow({
      where: { id },
      include: { egg: true, eggConfiguration: true },
    });
    const recipe =
      steamGameRecipe(service.egg?.key) ??
      nativeArchiveRecipe(service.egg?.key);
    if (
      !recipe &&
      !['tyravex.hytale.vanilla', 'tyravex.sevendaystodie.vanilla'].includes(
        service.egg?.key ?? '',
      )
    )
      throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
    const values = decryptServiceEnvironment(
      id,
      service.eggConfiguration?.environmentEncrypted,
    );
    // Recheck after the read so a revoked membership cannot return environment values.
    const access = await resolveServiceAccess(
      this.prisma,
      req.user.id,
      id,
      'service:environment:view',
    );
    const names = recipe
      ? recipe.variables.filter((v) => !v.secret).map((v) => v.name)
      : service.egg!.key === 'tyravex.hytale.vanilla'
        ? ['HYTALE_PATCHLINE']
        : [
            'SDTD_SERVER_NAME',
            'SDTD_GAME_NAME',
            'SDTD_WORLD',
            'SDTD_MAX_PLAYERS',
            'SDTD_BRANCH',
            'SDTD_PLATFORM',
          ];
    // Explicit projection prevents OAuth tokens, passwords and custom secrets from becoming form values.
    return {
      values: Object.fromEntries(
        names
          .filter((name) => values[name] !== undefined || recipe)
          .map((name) => [
            name,
            values[name] ??
              recipe?.variables.find((v) => v.name === name)?.default ??
              '',
          ]),
      ),
      passwordConfigured: recipe
        ? recipe.variables.some((v) => v.secret && !!values[v.name])
        : !!values.SDTD_PASSWORD,
      secretPresence: Object.fromEntries(
        (recipe
          ? recipe.variables
              .filter((field) => field.secret)
              .map((field) => field.name)
          : service.egg!.key === 'tyravex.sevendaystodie.vanilla'
            ? ['SDTD_PASSWORD']
            : []
        ).map((name) => [name, !!values[name]]),
      ),
      isOwner: access.isOwner,
      canManage: access.permissions.includes('service:environment:manage'),
    };
  }
}
