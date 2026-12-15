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
  AdminSupplierVerificationQueryDto,
  DecideSupplierVerificationDto,
  RevokeSupplierVerificationDto,
} from './dto/supplier-verification.dto';
import { SupplierVerificationsService } from './supplier-verifications.service';

@ApiTags('Admin supplier verifications')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('verification.review')
@Controller('admin')
export class AdminSupplierVerificationsController {
  constructor(private readonly verifications: SupplierVerificationsService) {}

  @Get('verifications')
  @ApiOperation({ summary: 'List supplier identity verification requests' })
  list(@Query() query: AdminSupplierVerificationQueryDto) {
    return this.verifications.listAdmin(query);
  }

  @Get('verifications/:verificationId')
  @ApiOperation({ summary: 'Get supplier verification metadata' })
  @ApiParam({ name: 'verificationId', format: 'uuid' })
  get(@Param('verificationId', ParseUUIDPipe) verificationId: string) {
    return this.verifications.getAdmin(verificationId);
  }

  @Post('verifications/:verificationId/document-access')
  @ApiOperation({ summary: 'Create short-lived access to a private document' })
  @ApiParam({ name: 'verificationId', format: 'uuid' })
  createDocumentAccess(
    @Param('verificationId', ParseUUIDPipe) verificationId: string,
  ) {
    return this.verifications.createDocumentAccess(verificationId);
  }

  @Patch('verifications/:verificationId/decision')
  @ApiOperation({ summary: 'Approve or reject supplier identity verification' })
  @ApiParam({ name: 'verificationId', format: 'uuid' })
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('verificationId', ParseUUIDPipe) verificationId: string,
    @Body() input: DecideSupplierVerificationDto,
  ) {
    return this.verifications.decide(verificationId, user.id, input);
  }

  @Patch('verifications/:verificationId/revocation')
  @ApiOperation({ summary: 'Revoke an approved supplier verification' })
  @ApiParam({ name: 'verificationId', format: 'uuid' })
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('verificationId', ParseUUIDPipe) verificationId: string,
    @Body() input: RevokeSupplierVerificationDto,
  ) {
    return this.verifications.revoke(verificationId, user.id, input);
  }
}
