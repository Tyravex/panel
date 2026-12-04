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
    if (!['vanilla', 'paper', 'fabric'].includes(engine))
      throw new BadRequestException('SOFTWARE_ENGINE_UNSUPPORTED');
    const service = await this.views.service(id, ownerId);
    // A target Egg is validated by the preview; only the installed Egg's policy bounds this read.
    if (eggId && eggId !== service.eggId)
      throw new BadRequestException('SOFTWARE_VERSION_EGG_CHANGED');
    const catalog = (service.egg?.manifest as unknown as EggManifest | null)
      ?.catalog;
    if (catalog?.install.mode !== 'minecraft' || !catalog.minecraft)
      throw new BadRequestException('SOFTWARE_UNAVAILABLE');
    const versions = await this.minecraft.list(catalog.minecraft.versions);
    if (engine === 'vanilla') return versions;
    const supported = new Set(
      await this.providers.versions(engine === 'paper' ? 'paper' : 'fabric'),
    );
    return versions.filter((version) => supported.has(version.id));
  }
}
