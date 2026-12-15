import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { CreateCheckoutDto } from './dto/checkout.dto';
import { CheckoutsService } from './checkouts.service';

@ApiTags('Checkouts')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('checkouts')
export class CheckoutsController {
  constructor(private readonly checkoutsService: CheckoutsService) {}

  @Post('quote')
  @ApiOperation({ summary: 'Validate cart availability and current prices' })
  quote(@Req() request: AuthenticatedRequest) {
    return this.checkoutsService.quote(request.user?.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create COD checkout and one order per supplier' })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  create(
    @Req() request: AuthenticatedRequest,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() input: CreateCheckoutDto,
  ) {
    return this.checkoutsService.create(
      request.user?.id,
      {
        email: request.user?.email,
        fullName: request.user?.fullName,
        phone: request.user?.phone,
      },
      undefined,
      idempotencyKey,
      input,
    );
  }

  @Get(':checkoutNumber')
  @ApiOperation({ summary: 'Get an owned checkout and its supplier orders' })
  getByNumber(
    @Param('checkoutNumber') checkoutNumber: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.checkoutsService.getByNumber(
      checkoutNumber,
      request.user?.id,
      undefined,
    );
  }

  @Get(':checkoutNumber/receipt')
  @ApiOperation({
    summary: 'Get receipt-generation status for checkout orders',
  })
  getReceipts(
    @Param('checkoutNumber') checkoutNumber: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.checkoutsService.getReceipts(
      checkoutNumber,
      request.user?.id,
      undefined,
    );
  }
}
