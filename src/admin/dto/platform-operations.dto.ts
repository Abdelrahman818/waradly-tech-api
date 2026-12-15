import { Transform, Type, type TransformFnParams } from 'class-transformer';
import { AnalyticsExportType, AnnouncementSeverity } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../catalog/dto/pagination-query.dto';

function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function parseBoolean({ value }: TransformFnParams): unknown {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return value;
}

export class AnnouncementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateAnnouncementDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;

  @ApiProperty({ enum: AnnouncementSeverity })
  @IsEnum(AnnouncementSeverity)
  severity!: AnnouncementSeverity;

  @ApiProperty()
  @Transform(parseBoolean)
  @IsBoolean()
  requiresAcknowledgement!: boolean;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  isActive = false;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endsAt?: string | null;
}

export class UpdateAnnouncementDto {
  @ApiPropertyOptional({ maxLength: 160 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  @IsOptional()
  body?: string;

  @ApiPropertyOptional({ enum: AnnouncementSeverity })
  @IsEnum(AnnouncementSeverity)
  @IsOptional()
  severity?: AnnouncementSeverity;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  requiresAcknowledgement?: boolean;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endsAt?: string | null;
}

export class CreateBannerDto {
  @ApiProperty({ maxLength: 120 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title!: string;

  @ApiProperty({ format: 'uri' })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  imageUrl!: string;

  @ApiProperty({ maxLength: 200 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  altText!: string;

  @ApiPropertyOptional({ format: 'uri' })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  @IsOptional()
  targetUrl?: string | null;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  isActive = false;

  @ApiPropertyOptional({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder = 0;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endsAt?: string | null;
}

export class UpdateBannerDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ format: 'uri' })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  @IsOptional()
  imageUrl?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @IsOptional()
  altText?: string;

  @ApiPropertyOptional({ format: 'uri', nullable: true })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  @IsOptional()
  targetUrl?: string | null;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endsAt?: string | null;
}

export class MaintenanceSettingsDto {
  @ApiProperty()
  @Transform(parseBoolean)
  @IsBoolean()
  isEnabled!: boolean;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  publicMessage?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsDateString()
  @IsOptional()
  startsAt?: string | null;
}

export class MarketplaceSettingsDto {
  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  promotionPrice!: number;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  verificationMonthlyPrice!: number;

  @ApiProperty({ minimum: 0, maximum: 365 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  subscriptionGraceDays!: number;
}

export class DashboardPreferencesDto {
  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  preferences!: Prisma.InputJsonObject;
}

export class AnalyticsExportDto {
  @ApiProperty({ enum: AnalyticsExportType })
  @IsEnum(AnalyticsExportType)
  type!: AnalyticsExportType;
}

export class AuditLogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsString()
  @MaxLength(100)
  @IsOptional()
  action?: string;
}
