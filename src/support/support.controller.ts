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
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  AttachSupportFileDto,
  CreateSupportMessageDto,
  CreateSupportTicketDto,
} from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Support')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('support/tickets')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'List the current user support tickets' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.support.listUserTickets(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a support ticket' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateSupportTicketDto,
  ) {
    return this.support.createTicket(user.id, input);
  }

  @Get(':ticketId')
  @ApiOperation({ summary: 'Get an owned or assigned support ticket' })
  @ApiParam({ name: 'ticketId', format: 'uuid' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
  ) {
    return this.support.getTicket(user, ticketId);
  }

  @Post(':ticketId/messages')
  @ApiOperation({ summary: 'Add a message to an accessible support ticket' })
  @ApiParam({ name: 'ticketId', format: 'uuid' })
  addMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() input: CreateSupportMessageDto,
  ) {
    return this.support.addMessage(user, ticketId, input);
  }

  @Post(':ticketId/attachments')
  @ApiOperation({ summary: 'Attach a private media asset to a support ticket' })
  @ApiParam({ name: 'ticketId', format: 'uuid' })
  attach(
    @CurrentUser() user: AuthenticatedUser,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() input: AttachSupportFileDto,
  ) {
    return this.support.attachFile(user, ticketId, input);
  }
}
