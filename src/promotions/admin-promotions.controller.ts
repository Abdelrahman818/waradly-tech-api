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
import {
  AdminSupplierPromotionQueryDto,
  DecideSupplierPromotionDto,
} from './dto/supplier-promotion.dto';
import { PromotionsService } from './promotions.service';

@ApiTags('Admin promotions')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('marketing.manage')
@Controller('admin/promotions')
export class AdminPromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Get()
  @ApiOperation({ summary: 'List featured product promotion requests' })
  list(@Query() query: AdminSupplierPromotionQueryDto) {
    return this.promotions.listAdmin(query);
  }

  @Get(':promotionId')
  @ApiOperation({ summary: 'Get featured product promotion details' })
  @ApiParam({ name: 'promotionId', format: 'uuid' })
  get(@Param('promotionId', ParseUUIDPipe) promotionId: string) {
    return this.promotions.getAdmin(promotionId);
  }

  @Patch(':promotionId/decision')
  @ApiOperation({ summary: 'Approve or reject a featured promotion' })
  @ApiParam({ name: 'promotionId', format: 'uuid' })
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('promotionId', ParseUUIDPipe) promotionId: string,
    @Body() input: DecideSupplierPromotionDto,
  ) {
    return this.promotions.decide(promotionId, user.id, input);
  }
}
