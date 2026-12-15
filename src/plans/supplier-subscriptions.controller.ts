import {
  Body,
  Controller,
  Delete,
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
import { CreateSubscriptionRequestDto } from './dto/plan.dto';
import { PlansService } from './plans.service';

@ApiTags('Supplier subscriptions')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller()
export class SupplierSubscriptionsController {
  constructor(private readonly plansService: PlansService) {}

  @Get('supplier/subscription')
  @ApiOperation({ summary: 'Get the current supplier subscription' })
  getCurrent(@CurrentUser() user: AuthenticatedUser) {
    return this.plansService.getCurrentSubscription(user.id);
  }

  @Post('supplier/subscription-requests')
  @ApiOperation({ summary: 'Request an active supplier plan' })
  createRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateSubscriptionRequestDto,
  ) {
    return this.plansService.createSubscriptionRequest(user.id, input);
  }

  @Get('supplier/subscription-requests')
  @ApiOperation({ summary: 'List the current supplier subscription requests' })
  listRequests(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.plansService.listSubscriptionRequests(user.id, query);
  }

  @Get('supplier/subscription-requests/:requestId')
  @ApiOperation({ summary: 'Get an owned subscription request' })
  @ApiParam({ name: 'requestId', format: 'uuid' })
  getRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.plansService.getSubscriptionRequest(user.id, requestId);
  }

  @Delete('supplier/subscription-requests/:requestId')
  @ApiOperation({ summary: 'Cancel an owned pending subscription request' })
  @ApiParam({ name: 'requestId', format: 'uuid' })
  cancelRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.plansService.cancelSubscriptionRequest(user.id, requestId);
  }
}
