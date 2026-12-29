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
    if (
      !['tyravex.hytale.vanilla', 'tyravex.sevendaystodie.vanilla'].includes(
        service.egg?.key ?? '',
      )
    )
      throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
    const values = decryptServiceEnvironment(
      id,
      service.eggConfiguration?.environmentEncrypted,
    );
    const access = await resolveServiceAccess(
      this.prisma,
      req.user.id,
      id,
      'service:environment:view',
    );
    const names =
      service.egg!.key === 'tyravex.hytale.vanilla'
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
          .filter((name) => values[name] !== undefined)
          .map((name) => [name, values[name]]),
      ),
      passwordConfigured: !!values.SDTD_PASSWORD,
      isOwner: access.isOwner,
      canManage: access.permissions.includes('service:environment:manage'),
    };
  }
}
