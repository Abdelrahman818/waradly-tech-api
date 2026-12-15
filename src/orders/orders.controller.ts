import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Patch,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  CancelOrderDto,
  GuestOrderLookupDto,
  SupplierOrderStatusDto,
} from './dto/order.dto';
import { CheckoutsService } from '../checkouts/checkouts.service';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: "List the authenticated customer's orders" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.ordersService.listCustomerOrders(user.id, query);
  }

  @Get('analytics')
  @ApiOperation({
    summary: "Get the authenticated customer's purchasing analytics",
  })
  analytics(@CurrentUser() user: AuthenticatedUser) {
    return this.ordersService.customerAnalytics(user.id);
  }

  @Get(':orderNumber')
  @ApiOperation({ summary: 'Get an owned order and its status history' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
  ) {
    return this.ordersService.getCustomerOrder(user.id, orderNumber);
  }

  @Post(':orderNumber/cancellation-requests')
  @ApiOperation({ summary: 'Cancel an owned order and record the reason' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
    @Body() input: CancelOrderDto,
  ) {
    return this.ordersService.cancelCustomerOrder(
      orderNumber,
      input.reason,
      user.id,
    );
  }

  @Post(':orderNumber/confirm-delivery')
  @ApiOperation({ summary: 'Explicitly confirm delivery of an owned order' })
  confirmDelivery(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
  ) {
    return this.ordersService.confirmCustomerDelivery(orderNumber, user.id);
  }

  @Get(':orderNumber/receipt')
  @ApiOperation({ summary: 'Get receipt generation status for an owned order' })
  receipt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
  ) {
    return this.ordersService.getCustomerReceipt(user.id, orderNumber);
  }
}

@ApiTags('Supplier orders')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('supplier/orders')
export class SupplierOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List orders belonging to the supplier profile' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.ordersService.listSupplierOrders(user.id, query);
  }

  @Get(':orderNumber')
  @ApiOperation({ summary: 'Get an order belonging to the supplier profile' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
  ) {
    return this.ordersService.getSupplierOrder(user.id, orderNumber);
  }

  @Post(':orderNumber/read')
  @ApiOperation({ summary: 'Mark a supplier order as read' })
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
  ) {
    return this.ordersService.markSupplierOrderRead(user.id, orderNumber);
  }

  @Patch(':orderNumber/status')
  @ApiOperation({ summary: 'Advance an order through supplier status steps' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
    @Body() input: SupplierOrderStatusDto,
  ) {
    return this.ordersService.updateSupplierOrderStatus(
      user.id,
      orderNumber,
      input,
    );
  }
}

@ApiTags('Guest orders')
@Controller('guest/orders')
export class GuestOrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly checkoutsService: CheckoutsService,
  ) {}

  @Post('lookup')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Verify an order number and phone and issue limited guest access',
  })
  lookup(@Body() input: GuestOrderLookupDto) {
    return this.checkoutsService.issueGuestAccess(
      input.orderNumber,
      input.phone,
    );
  }

  @Get(':orderNumber')
  @ApiOperation({ summary: 'Get a guest order using its limited access token' })
  @ApiHeader({ name: 'X-Guest-Order-Token', required: true })
  get(
    @Param('orderNumber') orderNumber: string,
    @Headers('x-guest-order-token') token?: string,
  ) {
    return this.ordersService.getGuestOrder(
      orderNumber,
      this.requireGuestToken(token),
    );
  }

  @Post(':orderNumber/cancellation-requests')
  @ApiOperation({ summary: 'Cancel a verified guest order' })
  @ApiHeader({ name: 'X-Guest-Order-Token', required: true })
  cancel(
    @Param('orderNumber') orderNumber: string,
    @Headers('x-guest-order-token') token: string | undefined,
    @Body() input: CancelOrderDto,
  ) {
    return this.ordersService.cancelCustomerOrder(
      orderNumber,
      input.reason,
      undefined,
      this.requireGuestToken(token),
    );
  }

  @Post(':orderNumber/confirm-delivery')
  @ApiOperation({ summary: 'Explicitly confirm guest-order delivery' })
  @ApiHeader({ name: 'X-Guest-Order-Token', required: true })
  confirmDelivery(
    @Param('orderNumber') orderNumber: string,
    @Headers('x-guest-order-token') token?: string,
  ) {
    return this.ordersService.confirmCustomerDelivery(
      orderNumber,
      undefined,
      this.requireGuestToken(token),
    );
  }

  @Get(':orderNumber/receipt')
  @ApiOperation({ summary: 'Get receipt generation status for a guest order' })
  @ApiHeader({ name: 'X-Guest-Order-Token', required: true })
  receipt(
    @Param('orderNumber') orderNumber: string,
    @Headers('x-guest-order-token') token?: string,
  ) {
    return this.ordersService.getGuestReceipt(
      orderNumber,
      this.requireGuestToken(token),
    );
  }

  private requireGuestToken(token?: string): string {
    if (!token) {
      throw new UnauthorizedException('X-Guest-Order-Token header is required');
    }

    return token;
  }
}
