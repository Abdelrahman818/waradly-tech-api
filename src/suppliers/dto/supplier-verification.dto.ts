import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SupplierVerificationStatus } from '@prisma/client';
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

export class CreateSupplierVerificationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  documentAssetId!: string;
}

export class DecideSupplierVerificationDto {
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

export class RevokeSupplierVerificationDto {
  @ApiProperty({ minLength: 2, maxLength: 1000 })
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  reason!: string;
}

export class AdminSupplierVerificationQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SupplierVerificationStatus })
  @IsOptional()
  @IsEnum(SupplierVerificationStatus)
  status?: SupplierVerificationStatus;
}
