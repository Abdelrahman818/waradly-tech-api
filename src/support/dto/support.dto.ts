import { Transform, type TransformFnParams } from 'class-transformer';
import { SupportTicketStatus } from '@prisma/client';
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

export enum SupportTicketCategory {
  ACCOUNT = 'ACCOUNT',
  PAYMENT = 'PAYMENT',
  ORDER = 'ORDER',
  TECHNICAL = 'TECHNICAL',
  OTHER = 'OTHER',
}

export class SupportTicketQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SupportTicketStatus })
  @IsEnum(SupportTicketStatus)
  @IsOptional()
  status?: SupportTicketStatus;
}

export class CreateSupportTicketDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  subject!: string;

  @ApiProperty({ enum: SupportTicketCategory })
  @IsEnum(SupportTicketCategory)
  category!: SupportTicketCategory;

  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  message!: string;
}

export class CreateSupportMessageDto {
  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;
}

export class AttachSupportFileDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  assetId!: string;
}

export class UpdateSupportTicketStatusDto {
  @ApiProperty({ enum: SupportTicketStatus })
  @IsEnum(SupportTicketStatus)
  status!: SupportTicketStatus;
}
