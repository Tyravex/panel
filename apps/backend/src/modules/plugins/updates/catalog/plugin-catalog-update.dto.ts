import { IsISO8601, IsString, Matches, MaxLength } from 'class-validator';

export class PluginCatalogPreviewDto {
  @IsString()
  @MaxLength(100)
  @Matches(/^[a-zA-Z0-9_.-]+$/)
  repositoryId!: string;
}

export class PluginCatalogUpdateDto extends PluginCatalogPreviewDto {
  @IsString()
  @MaxLength(200)
  @Matches(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  availableVersion!: string;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  sha256!: string;

  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;
}
