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
import { ReportsQueryDto, UpdateReportDto } from './dto/reports.dto';
import { ReportsService } from './reports.service';

@ApiTags('Admin reports')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('content.moderate')
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'List content reports for moderation' })
  list(@Query() query: ReportsQueryDto) {
    return this.reports.listAdmin(query);
  }

  @Get(':reportId')
  @ApiOperation({ summary: 'Get a content report and its private evidence' })
  @ApiParam({ name: 'reportId', format: 'uuid' })
  get(@Param('reportId', ParseUUIDPipe) reportId: string) {
    return this.reports.getAdmin(reportId);
  }

  @Patch(':reportId')
  @ApiOperation({ summary: 'Update a content report status and resolution' })
  @ApiParam({ name: 'reportId', format: 'uuid' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() input: UpdateReportDto,
  ) {
    return this.reports.update(user.id, reportId, input);
  }
}
