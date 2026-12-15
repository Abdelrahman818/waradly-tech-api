import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SupplierPromotionStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../catalog/dto/pagination-query.dto';

export class CreateSupplierPromotionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;
}

export class DecideSupplierPromotionDto {
  @ApiProperty()
  @IsBoolean()
  approved!: boolean;

  @ApiPropertyOptional({ minLength: 2, maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  reason?: string;
}

export class AdminSupplierPromotionQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SupplierPromotionStatus })
  @IsOptional()
  @IsEnum(SupplierPromotionStatus)
  status?: SupplierPromotionStatus;
}
