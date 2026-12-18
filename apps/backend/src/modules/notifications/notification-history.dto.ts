import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsISO8601,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SEVERITIES,
} from '@shared/types';
export class NotificationHistoryDto {
  @IsOptional() @IsIn(['all', 'personal', 'admin']) audience?: string;
  @IsOptional() @IsIn(NOTIFICATION_CATEGORIES) category?: string;
  @IsOptional() @IsIn(NOTIFICATION_SEVERITIES) severity?: string;
  @IsOptional()
  @IsIn([
    'SERVICE',
    'NODE',
    'ACCOUNT',
    'SYSTEM',
    'PANEL_BACKUP',
    'MAIL',
    'PLUGIN',
  ])
  resourceType?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9_.:-]{1,100}$/) resourceId?: string;
  @IsOptional() @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) to?: string;
  @IsOptional()
  @IsIn([
    'all',
    'unread',
    'success',
    'error',
    'critical',
    'important',
    'warning',
    'info',
  ])
  status?: string;
  @IsOptional() @IsIn(['true']) unread?: string;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{1,64}$/) serviceId?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  cursor?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
