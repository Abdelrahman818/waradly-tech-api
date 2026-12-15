import {
  Body,
  Controller,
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
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import {
  CreateDisputeMessageDto,
  DecideDisputeDto,
  DisputesQueryDto,
} from './dto/disputes.dto';
import { DisputesService } from './disputes.service';

@ApiTags('Admin disputes')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('orders.manage')
@Controller('admin/disputes')
export class AdminDisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get()
  @ApiOperation({ summary: 'List disputes for Admin review' })
  list(@Query() query: DisputesQueryDto) {
    return this.disputes.listAdmin(query);
  }

  @Get(':disputeId')
  @ApiOperation({ summary: 'Get a dispute and its evidence' })
  @ApiParam({ name: 'disputeId', format: 'uuid' })
  get(@Param('disputeId', ParseUUIDPipe) disputeId: string) {
    return this.disputes.getAdmin(disputeId);
  }

  @Patch(':disputeId/decision')
  @ApiOperation({ summary: 'Resolve or reject an order dispute' })
  @ApiParam({ name: 'disputeId', format: 'uuid' })
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('disputeId', ParseUUIDPipe) disputeId: string,
    @Body() input: DecideDisputeDto,
  ) {
    return this.disputes.decide(user, disputeId, input);
  }

  @Post(':disputeId/messages')
  @ApiOperation({ summary: 'Add an Admin message to a dispute' })
  @ApiParam({ name: 'disputeId', format: 'uuid' })
  addMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('disputeId', ParseUUIDPipe) disputeId: string,
    @Body() input: CreateDisputeMessageDto,
  ) {
    return this.disputes.addMessage(user, disputeId, input);
  }
}
