import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  SYSTEM_OPERATION_KINDS,
  SYSTEM_OPERATION_STATUSES,
  type SystemOperationHistoryQuery,
} from '@shared/types';

export class SystemOperationHistoryDto implements SystemOperationHistoryQuery {
  @IsOptional()
  @IsIn(['all', ...SYSTEM_OPERATION_KINDS])
  kind?: SystemOperationHistoryQuery['kind'];
  @IsOptional()
  @IsIn(['all', ...SYSTEM_OPERATION_STATUSES])
  status?: SystemOperationHistoryQuery['status'];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
}
