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
  CreateSupportMessageDto,
  SupportTicketQueryDto,
  UpdateSupportTicketStatusDto,
} from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Admin support')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('support.manage')
@Controller('admin/support/tickets')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'List support tickets for the Admin queue' })
  list(@Query() query: SupportTicketQueryDto) {
    return this.support.listAdminTickets(query);
  }

  @Get(':ticketId')
  @ApiOperation({ summary: 'Get a support ticket and its conversation' })
  @ApiParam({ name: 'ticketId', format: 'uuid' })
  get(@Param('ticketId', ParseUUIDPipe) ticketId: string) {
    return this.support.getAdminTicket(ticketId);
  }

  @Patch(':ticketId/status')
  @ApiOperation({ summary: 'Update the support ticket status' })
  @ApiParam({ name: 'ticketId', format: 'uuid' })
  updateStatus(
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateSupportTicketStatusDto,
  ) {
    return this.support.updateTicketStatus(user.id, ticketId, input);
  }

  @Post(':ticketId/messages')
  @ApiOperation({ summary: 'Send a support response to the ticket owner' })
  @ApiParam({ name: 'ticketId', format: 'uuid' })
  addMessage(
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateSupportMessageDto,
  ) {
    return this.support.addMessage(user, ticketId, input);
  }
}
