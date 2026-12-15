import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

function transformDurationDays(value: unknown): unknown {
  return value == null ? value : Number(value);
}

export class CreatePlanDto {
  @ApiProperty({ minLength: 2, maxLength: 100 })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ minimum: 0, maximum: 9999999999.99 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999.99)
  price!: number;

  @ApiPropertyOptional({ minLength: 3, maxLength: 3, default: 'EGP' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency = 'EGP';

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 3650,
    nullable: true,
    description: 'Null means the plan does not expire',
  })
  @Transform(({ value }) => transformDurationDays(value))
  @IsInt()
  @Min(1)
  @Max(3650)
  @IsOptional()
  durationDays?: number | null;

  @ApiPropertyOptional({
    minimum: 1,
    nullable: true,
    description: 'Maximum published products; null means unlimited',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  productLimit?: number | null;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  @IsOptional()
  supportsBulkImport = false;

  @ApiPropertyOptional({
    default: false,
    description: 'Plans are inactive by default until explicitly configured',
  })
  @IsBoolean()
  @IsOptional()
  isActive = false;

  @ApiPropertyOptional({ minimum: 0, maximum: 10000 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  @IsOptional()
  sortOrder = 0;
}

export class UpdatePlanDto extends PartialType(CreatePlanDto) {}

export class CreateSubscriptionRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  planId!: string;
}
