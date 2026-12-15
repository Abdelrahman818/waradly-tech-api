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
import {
  AttachDisputeEvidenceDto,
  CreateDisputeDto,
  CreateDisputeMessageDto,
  DisputesQueryDto,
} from './dto/disputes.dto';
import { DisputesService } from './disputes.service';

@ApiTags('Disputes')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller()
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get('disputes')
  @ApiOperation({ summary: 'List disputes for the current participant' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DisputesQueryDto,
  ) {
    return this.disputes.list(user, query);
  }

  @Post('orders/:orderNumber/disputes')
  @ApiOperation({ summary: 'Open a dispute on a participating order' })
  @ApiParam({ name: 'orderNumber' })
  open(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderNumber') orderNumber: string,
    @Body() input: CreateDisputeDto,
  ) {
    return this.disputes.open(user, orderNumber, input);
  }

  @Get('disputes/:disputeId')
  @ApiOperation({ summary: 'Get a dispute as a participant or order manager' })
  @ApiParam({ name: 'disputeId', format: 'uuid' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('disputeId', ParseUUIDPipe) disputeId: string,
  ) {
    return this.disputes.get(user, disputeId);
  }

  @Post('disputes/:disputeId/messages')
  @ApiOperation({ summary: 'Add a participant dispute message' })
  @ApiParam({ name: 'disputeId', format: 'uuid' })
  addMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('disputeId', ParseUUIDPipe) disputeId: string,
    @Body() input: CreateDisputeMessageDto,
  ) {
    return this.disputes.addMessage(user, disputeId, input);
  }

  @Post('disputes/:disputeId/evidence')
  @ApiOperation({ summary: 'Attach private evidence to a dispute' })
  @ApiParam({ name: 'disputeId', format: 'uuid' })
  addEvidence(
    @CurrentUser() user: AuthenticatedUser,
    @Param('disputeId', ParseUUIDPipe) disputeId: string,
    @Body() input: AttachDisputeEvidenceDto,
  ) {
    return this.disputes.addEvidence(user, disputeId, input);
  }
}
