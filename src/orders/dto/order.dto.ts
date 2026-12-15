import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class CancelOrderDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class SupplierOrderStatusDto {
  @ApiProperty({
    enum: [
      'CONFIRMED',
      'PROCESSING',
      'SHIPPED',
      'AWAITING_CUSTOMER_CONFIRMATION',
    ],
  })
  @IsIn([
    'CONFIRMED',
    'PROCESSING',
    'SHIPPED',
    'AWAITING_CUSTOMER_CONFIRMATION',
  ])
  status!:
    'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'AWAITING_CUSTOMER_CONFIRMATION';
}

export class GuestOrderLookupDto {
  @ApiProperty({ minLength: 10, maxLength: 40 })
  @IsString()
  @MinLength(10)
  @MaxLength(40)
  orderNumber!: string;

  @ApiProperty({ minLength: 5, maxLength: 32 })
  @IsString()
  @MinLength(5)
  @MaxLength(32)
  phone!: string;
}
