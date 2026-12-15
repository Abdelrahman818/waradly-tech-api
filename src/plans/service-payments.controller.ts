import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  AttachPaymentProofDto,
  CreateServicePaymentRequestDto,
} from './dto/service-payment.dto';
import { ServicePaymentsService } from './service-payments.service';

@ApiTags('Supplier service payments')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller()
export class SupplierServicePaymentsController {
  constructor(private readonly servicePayments: ServicePaymentsService) {}

  @Post('supplier/service-payment-requests')
  @ApiOperation({ summary: 'Create a manual service payment request' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateServicePaymentRequestDto,
  ) {
    return this.servicePayments.create(user.id, input);
  }

  @Post('supplier/service-payment-requests/:requestId/proof')
  @ApiOperation({ summary: 'Attach a private payment proof upload' })
  @ApiParam({ name: 'requestId', format: 'uuid' })
  attachProof(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() input: AttachPaymentProofDto,
  ) {
    return this.servicePayments.attachProof(user.id, requestId, input);
  }

  @Get('supplier/service-payment-requests')
  @ApiOperation({ summary: 'List the current supplier payment requests' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.servicePayments.listSupplier(user.id, query);
  }
}
