import {
  Body,
  Controller,
  Get,
  Param,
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
import {
  AdminOrdersQueryDto,
  ReviewAdminOrderDto,
} from './dto/admin-order.dto';
import { OrdersService } from './orders.service';

@ApiTags('Admin orders')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('orders.manage')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List orders for Admin review' })
  list(@Query() query: AdminOrdersQueryDto) {
    return this.ordersService.listAdminOrders(query);
  }

  @Get(':orderNumber')
  @ApiOperation({ summary: 'Get an order and its history for Admin review' })
  @ApiParam({ name: 'orderNumber' })
  get(@Param('orderNumber') orderNumber: string) {
    return this.ordersService.getAdminOrder(orderNumber);
  }

  @Patch(':orderNumber/review')
  @ApiOperation({ summary: 'Record follow-up on an order requiring review' })
  @ApiParam({ name: 'orderNumber' })
  review(
    @Param('orderNumber') orderNumber: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: ReviewAdminOrderDto,
  ) {
    return this.ordersService.reviewAdminOrder(orderNumber, user.id, input);
  }
}
