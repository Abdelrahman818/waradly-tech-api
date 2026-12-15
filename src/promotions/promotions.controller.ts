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
import { CreateSupplierPromotionDto } from './dto/supplier-promotion.dto';
import { PromotionsService } from './promotions.service';

@ApiTags('Supplier promotions')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('supplier/promotions')
export class SupplierPromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Post()
  @ApiOperation({ summary: 'Request a featured product promotion' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateSupplierPromotionDto,
  ) {
    return this.promotions.create(user.id, input);
  }

  @Get()
  @ApiOperation({ summary: "List the current supplier's promotions" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.promotions.listSupplier(user.id, query);
  }

  @Get(':promotionId')
  @ApiOperation({ summary: "Get the current supplier's promotion" })
  @ApiParam({ name: 'promotionId', format: 'uuid' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('promotionId', ParseUUIDPipe) promotionId: string,
  ) {
    return this.promotions.getSupplier(user.id, promotionId);
  }

  @Post(':promotionId/renewals')
  @ApiOperation({ summary: 'Request a manual featured promotion renewal' })
  @ApiParam({ name: 'promotionId', format: 'uuid' })
  renew(
    @CurrentUser() user: AuthenticatedUser,
    @Param('promotionId', ParseUUIDPipe) promotionId: string,
  ) {
    return this.promotions.renew(user.id, promotionId);
  }

  @Delete(':promotionId')
  @ApiOperation({ summary: 'Cancel a pending promotion request' })
  @ApiParam({ name: 'promotionId', format: 'uuid' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('promotionId', ParseUUIDPipe) promotionId: string,
  ) {
    return this.promotions.cancelPending(user.id, promotionId);
  }
}
