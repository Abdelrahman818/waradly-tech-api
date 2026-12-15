import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { DecideServicePaymentRequestDto } from './dto/service-payment.dto';
import { ServicePaymentsService } from './service-payments.service';

@ApiTags('Admin service payments')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('finance.manage')
@Controller('admin')
export class AdminServicePaymentsController {
  constructor(private readonly servicePayments: ServicePaymentsService) {}

  @Get('service-payment-requests')
  @ApiOperation({ summary: 'List manual service payment requests' })
  list(@Query() query: PaginationQueryDto) {
    return this.servicePayments.listAdmin(query);
  }

  @Get('service-payment-requests/:requestId')
  @ApiOperation({
    summary: 'Get payment details and a short-lived private proof URL',
  })
  @ApiParam({ name: 'requestId', format: 'uuid' })
  get(@Param('requestId', ParseUUIDPipe) requestId: string) {
    return this.servicePayments.getAdmin(requestId);
  }

  @Patch('service-payment-requests/:requestId/decision')
  @ApiOperation({ summary: 'Approve or reject a service payment request' })
  @ApiParam({ name: 'requestId', format: 'uuid' })
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() input: DecideServicePaymentRequestDto,
  ) {
    return this.servicePayments.decide(requestId, user.id, input);
  }
}
