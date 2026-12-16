import { IsIn, IsISO8601, IsOptional, IsString, Length } from 'class-validator';
import { PROJECT_SOURCE_TYPES } from '@shared/types';
import type { OwnerConfigurationInput, ProjectSourceType } from '@shared/types';

export class OwnerServiceConfigurationDto implements OwnerConfigurationInput {
  @IsOptional() @IsIn([...PROJECT_SOURCE_TYPES]) sourceType?: ProjectSourceType;
  @IsOptional() @IsString() @Length(1, 100) eggId?: string;
  @IsISO8601() expectedUpdatedAt!: string;
  @IsOptional() @IsString() @Length(1, 255) projectRepositoryUrl?: string;
  @IsOptional() @IsString() @Length(0, 100) projectRef?: string;
  @IsOptional() @IsString() @Length(1, 160) projectSubdirectory?: string;
  @IsOptional() @IsString() @Length(0, 64) profileId?: string;
  @IsOptional() @IsString() @Length(0, 20) runtimeVersion?: string;
}
