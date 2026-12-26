import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import type { PluginCatalogInstallInput } from '@shared/types';

export class PluginCatalogInstallDto implements PluginCatalogInstallInput {
  @IsOptional()
  @IsBoolean()
  startDisabled?: boolean;
  @IsString()
  @MaxLength(200)
  @Matches(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  version!: string;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  sha256!: string;
}
