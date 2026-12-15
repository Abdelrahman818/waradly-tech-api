import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { SpecificationFieldType } from '@prisma/client';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateSpecificationFieldDto {
  @ApiProperty({ pattern: '^[a-z][a-z0-9_]{0,49}$' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{0,49}$/)
  key!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nameEn!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nameAr!: string;

  @ApiProperty({ enum: SpecificationFieldType })
  @IsEnum(SpecificationFieldType)
  type!: SpecificationFieldType;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  isRequired = false;

  @ApiPropertyOptional({ type: [String], maxItems: 100 })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  @IsOptional()
  options?: string[];

  @ApiPropertyOptional({ minimum: 0, maximum: 10000 })
  @IsInt()
  @Min(0)
  @Max(10000)
  @IsOptional()
  sortOrder = 0;
}

export class UpdateSpecificationFieldDto extends PartialType(
  CreateSpecificationFieldDto,
) {}
