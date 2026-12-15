import { Transform, type TransformFnParams } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BrandSuggestionStatus } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from './pagination-query.dto';

function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateBrandSuggestionDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nameEn!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nameAr!: string;

  @ApiProperty({ pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', maxLength: 120 })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(120)
  slug!: string;

  @ApiPropertyOptional({ format: 'uri', maxLength: 2048 })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  logoUrl?: string;
}

export class BrandSuggestionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: BrandSuggestionStatus })
  @IsOptional()
  @IsEnum(BrandSuggestionStatus)
  status?: BrandSuggestionStatus;
}

export enum BrandSuggestionDecision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

export class DecideBrandSuggestionDto {
  @ApiProperty({ enum: BrandSuggestionDecision })
  @IsEnum(BrandSuggestionDecision)
  decision!: BrandSuggestionDecision;

  @ApiPropertyOptional({ minLength: 1, maxLength: 1000 })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason?: string;
}
