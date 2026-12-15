import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { CreatePlanDto, UpdatePlanDto } from './dto/plan.dto';
import { PlansService } from './plans.service';

@ApiTags('Admin plans')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('plans.manage')
@Controller('admin')
export class AdminPlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get('plans')
  @ApiOperation({ summary: 'List supplier plans for Admin' })
  list(@Query() query: PaginationQueryDto) {
    return this.plansService.listAdmin(query);
  }

  @Post('plans')
  @ApiOperation({ summary: 'Create a configurable supplier plan' })
  create(@Body() input: CreatePlanDto) {
    return this.plansService.createPlan(input);
  }

  @Get('plans/:planId')
  @ApiOperation({ summary: 'Get a supplier plan' })
  @ApiParam({ name: 'planId', format: 'uuid' })
  get(@Param('planId', ParseUUIDPipe) planId: string) {
    return this.plansService.getAdmin(planId);
  }

  @Patch('plans/:planId')
  @ApiOperation({ summary: 'Update a supplier plan' })
  @ApiParam({ name: 'planId', format: 'uuid' })
  update(
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() input: UpdatePlanDto,
  ) {
    return this.plansService.updatePlan(planId, input);
  }

  @Delete('plans/:planId')
  @ApiOperation({ summary: 'Delete or safely deactivate a supplier plan' })
  @ApiParam({ name: 'planId', format: 'uuid' })
  delete(@Param('planId', ParseUUIDPipe) planId: string) {
    return this.plansService.deletePlan(planId);
  }

  @Get('supplier-subscriptions')
  @ApiOperation({ summary: 'List supplier subscriptions' })
  listSubscriptions(@Query() query: PaginationQueryDto) {
    return this.plansService.listAdminSubscriptions(query);
  }

  @Get('supplier-subscriptions/:subscriptionId')
  @ApiOperation({ summary: 'Get a supplier subscription' })
  @ApiParam({ name: 'subscriptionId', format: 'uuid' })
  getSubscription(
    @Param('subscriptionId', ParseUUIDPipe) subscriptionId: string,
  ) {
    return this.plansService.getAdminSubscription(subscriptionId);
  }
}
