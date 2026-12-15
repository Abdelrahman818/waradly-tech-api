import { Transform, type TransformFnParams } from 'class-transformer';
import { ReportStatus, ReportTargetType } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../catalog/dto/pagination-query.dto';

function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class ReportsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ReportStatus })
  @IsEnum(ReportStatus)
  @IsOptional()
  status?: ReportStatus;
}

export class CreateReportDto {
  @ApiProperty({ enum: ReportTargetType })
  @IsEnum(ReportTargetType)
  targetType!: ReportTargetType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  targetId!: string;

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({ maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MaxLength(5000)
  @IsOptional()
  details?: string;
}

export class AttachReportEvidenceDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  assetId!: string;
}

export class UpdateReportDto {
  @ApiProperty({ enum: ReportStatus })
  @IsEnum(ReportStatus)
  status!: ReportStatus;

  @ApiPropertyOptional({ maxLength: 1000 })
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  resolutionNote?: string;
}
