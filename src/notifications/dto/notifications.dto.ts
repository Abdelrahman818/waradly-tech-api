import { Transform, type TransformFnParams } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../catalog/dto/pagination-query.dto';

function parseBoolean({ value }: TransformFnParams): unknown {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return value;
}

export class NotificationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ default: false })
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  unreadOnly = false;
}

export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  orderUpdatesEnabled?: boolean;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  paymentUpdatesEnabled?: boolean;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  securityAlertsEnabled?: boolean;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  supportUpdatesEnabled?: boolean;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  marketingEnabled?: boolean;

  @ApiPropertyOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  @IsOptional()
  systemUpdatesEnabled?: boolean;
}
