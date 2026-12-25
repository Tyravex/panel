import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { DatabaseHostConfiguration } from '@shared/types';
const engines = ['postgresql', 'mysql', 'mariadb', 'mongodb'];
export class DatabaseHostDto implements DatabaseHostConfiguration {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @IsIn(engines) engine!: 'postgresql' | 'mysql' | 'mariadb' | 'mongodb';
  @IsString() @MaxLength(253) @Matches(/^[a-zA-Z0-9:.-]+$/) hostname!: string;
  @IsInt() @Min(1) @Max(65535) port!: number;
  @IsBoolean() tls!: boolean;
  @IsBoolean() enabled!: boolean;
  @IsInt() @Min(1) @Max(100000) maxDatabases!: number;
  @IsString() @MinLength(1) @MaxLength(128) username!: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(1024) password?: string;
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-zA-Z0-9_-]+$/)
  authDatabase?: string;
  @IsOptional() @IsString() @MaxLength(8192) serverPublicKey?: string;
}
export class DatabasePolicyDto {
  @IsInt() @Min(0) @Max(1000) databaseLimit!: number;
  @IsInt() @Min(0) @Max(10000) userLimit!: number;
  @IsArray()
  @ArrayUnique()
  @IsIn(engines, { each: true })
  allowedEngines!: Array<'postgresql' | 'mysql' | 'mariadb' | 'mongodb'>;
}
export class CreateDatabaseDto {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @IsString() @MaxLength(64) hostId!: string;
}
export class CreateDatabaseUserDto {
  @IsIn(['read', 'readwrite', 'admin']) grant!: 'read' | 'readwrite' | 'admin';
}
