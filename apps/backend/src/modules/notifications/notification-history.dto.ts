import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
export class NotificationHistoryDto {
  @IsOptional() @IsIn(['all', 'unread', 'success', 'error', 'warning', 'info']) status?: string;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{1,64}$/) serviceId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) cursor?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
