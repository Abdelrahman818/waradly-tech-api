import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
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
import { AttachReportEvidenceDto, CreateReportDto } from './dto/reports.dto';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post('reports')
  @ApiOperation({ summary: 'Report visible marketplace content' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateReportDto,
  ) {
    return this.reports.create(user, input);
  }

  @Post('reports/:reportId/evidence')
  @ApiOperation({ summary: 'Attach private evidence to an owned report' })
  @ApiParam({ name: 'reportId', format: 'uuid' })
  addEvidence(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() input: AttachReportEvidenceDto,
  ) {
    return this.reports.addEvidence(user.id, reportId, input);
  }
}
