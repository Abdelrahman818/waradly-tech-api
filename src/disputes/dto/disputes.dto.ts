import { Transform, type TransformFnParams } from 'class-transformer';
import { DisputeStatus } from '@prisma/client';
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

export enum DisputeDecision {
  RESOLVE = 'RESOLVED',
  REJECT = 'REJECTED',
}

export class DisputesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: DisputeStatus })
  @IsEnum(DisputeStatus)
  @IsOptional()
  status?: DisputeStatus;
}

export class CreateDisputeDto {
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

export class CreateDisputeMessageDto {
  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;
}

export class AttachDisputeEvidenceDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  assetId!: string;
}

export class DecideDisputeDto {
  @ApiProperty({ enum: DisputeDecision })
  @IsEnum(DisputeDecision)
  decision!: DisputeDecision;

  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  resolution!: string;
}
