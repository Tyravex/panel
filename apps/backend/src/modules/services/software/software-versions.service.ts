import { Injectable, BadRequestException } from '@nestjs/common';
import type { EggManifest, MinecraftVersion } from '@shared/types';
import { SoftwareViewService } from './software-view.service';
import { MinecraftVersionsService } from '../minecraft/minecraft-versions.service';
import { MinecraftSoftwareProvider } from './providers/minecraft-software.provider';

@Injectable()
export class SoftwareVersionsService {
  constructor(
    private readonly views: SoftwareViewService,
    private readonly minecraft: MinecraftVersionsService,
    private readonly providers: MinecraftSoftwareProvider,
  ) {}
  async list(
    id: string,
    engine: string,
    eggId: string | undefined,
    ownerId?: number,
  ): Promise<MinecraftVersion[]> {
    if (
      ![
        'vanilla',
        'paper',
        'folia',
        'canvas',
        'spongevanilla',
        'arclight',
        'fabric',
        'quilt',
        'spigot',
        'purpur',
        'forge',
        'neoforge',
      ].includes(engine)
    )
      throw new BadRequestException('SOFTWARE_ENGINE_UNSUPPORTED');
    const service = await this.views.service(id, ownerId);
    // Ownership is checked above before reading a target's public, enabled definition.
    const egg =
      eggId && eggId !== service.eggId
        ? await this.views.versionEgg(eggId)
        : service.egg;
    if (!egg) throw new BadRequestException('SOFTWARE_VERSION_EGG_CHANGED');
    const catalog = (egg.manifest as unknown as EggManifest | null)?.catalog;
    if (catalog?.install.mode !== 'minecraft' || !catalog.minecraft)
      throw new BadRequestException('SOFTWARE_UNAVAILABLE');
    if (catalog.minecraft.engine && catalog.minecraft.engine !== engine)
      throw new BadRequestException('SOFTWARE_EGG_INCOMPATIBLE');
    const versions = await this.minecraft.list(catalog.minecraft.versions);
    if (engine === 'vanilla') return versions;
    const supported = new Set(await this.providers.versions(engine));
    return versions.filter((version) => supported.has(version.id));
  }
}
