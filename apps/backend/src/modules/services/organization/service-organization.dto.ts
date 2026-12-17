import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  SERVICE_GROUP_COLORS,
  SERVICE_LIBRARY_OWNERSHIP,
  SERVICE_LIBRARY_SORTS,
  SERVICE_LIBRARY_STATUSES,
  SERVICE_ORGANIZATION_LIMITS,
  type ServiceOrganizationData,
} from '@shared/types';

class PersonalServiceGroupDto {
  @IsUUID() id!: string;
  @IsString()
  @Length(1, SERVICE_ORGANIZATION_LIMITS.name)
  @Matches(/^[^\p{C}]+$/u)
  name!: string;
  @IsIn(SERVICE_GROUP_COLORS)
  color!: ServiceOrganizationData['groups'][number]['color'];
  @IsBoolean() collapsed!: boolean;
  @IsArray()
  @ArrayMaxSize(SERVICE_ORGANIZATION_LIMITS.services)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/^[a-zA-Z0-9_-]{1,100}$/, { each: true })
  serviceIds!: string[];
}
class ServiceLibraryPreferencesDto {
  @IsIn(SERVICE_LIBRARY_SORTS)
  sort!: ServiceOrganizationData['preferences']['sort'];
  @IsIn(SERVICE_LIBRARY_STATUSES)
  status!: ServiceOrganizationData['preferences']['status'];
  @IsIn(SERVICE_LIBRARY_OWNERSHIP)
  ownership!: ServiceOrganizationData['preferences']['ownership'];
  @IsBoolean() favoritesOnly!: boolean;
}
class ServiceOrganizationDataDto implements ServiceOrganizationData {
  @IsArray()
  @ArrayMaxSize(SERVICE_ORGANIZATION_LIMITS.groups)
  @ValidateNested({ each: true })
  @Type(() => PersonalServiceGroupDto)
  groups!: PersonalServiceGroupDto[];
  @IsArray()
  @ArrayMaxSize(SERVICE_ORGANIZATION_LIMITS.services)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/^[a-zA-Z0-9_-]{1,100}$/, { each: true })
  order!: string[];
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ServiceLibraryPreferencesDto)
  preferences!: ServiceLibraryPreferencesDto;
}
export class SaveServiceOrganizationDto {
  @IsInt() @Min(0) @Max(2147483646) revision!: number;
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ServiceOrganizationDataDto)
  data!: ServiceOrganizationDataDto;
}
