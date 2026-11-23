import { IsIn, IsISO8601, IsOptional, IsString, Length } from 'class-validator';

export class OwnerServiceConfigurationDto {
  @IsOptional() @IsIn(['FILES', 'APPLICATION', 'GIT']) sourceType?: 'FILES' | 'APPLICATION' | 'GIT';
  @IsOptional() @IsString() @Length(1, 100) eggId?: string;
  @IsISO8601() expectedUpdatedAt!: string;
  @IsOptional() @IsString() @Length(1, 255) projectRepositoryUrl?: string;
  @IsOptional() @IsString() @Length(0, 100) projectRef?: string;
  @IsOptional() @IsString() @Length(1, 160) projectSubdirectory?: string;
  @IsOptional() @IsString() @Length(0, 64) profileId?: string;
  @IsOptional() @IsString() @Length(0, 20) runtimeVersion?: string;
}
