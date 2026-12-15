import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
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
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  AnnouncementsQueryDto,
  AuditLogQueryDto,
  AnalyticsExportDto,
  CreateAnnouncementDto,
  CreateBannerDto,
  DashboardPreferencesDto,
  MaintenanceSettingsDto,
  MarketplaceSettingsDto,
  UpdateAnnouncementDto,
  UpdateBannerDto,
} from './dto/platform-operations.dto';
import { PlatformOperationsService } from './platform-operations.service';

@ApiTags('Public platform')
@Controller()
export class PublicPlatformController {
  constructor(private readonly platform: PlatformOperationsService) {}

  @Get('announcements')
  @ApiOperation({ summary: 'List active platform announcements' })
  announcements() {
    return this.platform.listPublicAnnouncements();
  }

  @Post('announcements/:announcementId/acknowledgements')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Acknowledge an active announcement' })
  @ApiParam({ name: 'announcementId', format: 'uuid' })
  acknowledge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('announcementId', ParseUUIDPipe) announcementId: string,
  ) {
    return this.platform.acknowledgeAnnouncement(user.id, announcementId);
  }

  @Get('maintenance')
  @ApiOperation({ summary: 'Get current public maintenance status' })
  maintenance() {
    return this.platform.getPublicMaintenance();
  }
}

@ApiTags('Admin platform operations')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@Controller('admin')
export class AdminPlatformOperationsController {
  constructor(private readonly platform: PlatformOperationsService) {}

  @Get('announcements')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'List announcements for Admin management' })
  listAnnouncements(@Query() query: AnnouncementsQueryDto) {
    return this.platform.listAnnouncements(query);
  }

  @Post('announcements')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'Create a platform announcement' })
  createAnnouncement(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateAnnouncementDto,
  ) {
    return this.platform.createAnnouncement(user.id, input);
  }

  @Patch('announcements/:announcementId')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'Update a platform announcement' })
  @ApiParam({ name: 'announcementId', format: 'uuid' })
  updateAnnouncement(
    @CurrentUser() user: AuthenticatedUser,
    @Param('announcementId', ParseUUIDPipe) announcementId: string,
    @Body() input: UpdateAnnouncementDto,
  ) {
    return this.platform.updateAnnouncement(user.id, announcementId, input);
  }

  @Delete('announcements/:announcementId')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'Deactivate a platform announcement' })
  @ApiParam({ name: 'announcementId', format: 'uuid' })
  deleteAnnouncement(
    @CurrentUser() user: AuthenticatedUser,
    @Param('announcementId', ParseUUIDPipe) announcementId: string,
  ) {
    return this.platform.deleteAnnouncement(user.id, announcementId);
  }

  @Get('banners')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'List platform banners' })
  listBanners(@Query() query: PaginationQueryDto) {
    return this.platform.listBanners(query);
  }

  @Post('banners')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'Create a platform banner' })
  createBanner(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateBannerDto,
  ) {
    return this.platform.createBanner(user.id, input);
  }

  @Patch('banners/:bannerId')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'Update a platform banner' })
  @ApiParam({ name: 'bannerId', format: 'uuid' })
  updateBanner(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bannerId', ParseUUIDPipe) bannerId: string,
    @Body() input: UpdateBannerDto,
  ) {
    return this.platform.updateBanner(user.id, bannerId, input);
  }

  @Delete('banners/:bannerId')
  @RequirePermissions('marketing.manage')
  @ApiOperation({ summary: 'Delete a platform banner' })
  @ApiParam({ name: 'bannerId', format: 'uuid' })
  deleteBanner(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bannerId', ParseUUIDPipe) bannerId: string,
  ) {
    return this.platform.deleteBanner(user.id, bannerId);
  }

  @Get('settings/maintenance')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Get maintenance settings' })
  getMaintenanceSettings() {
    return this.platform.getMaintenanceSettings();
  }

  @Put('settings/maintenance')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Replace maintenance settings' })
  updateMaintenanceSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: MaintenanceSettingsDto,
  ) {
    return this.platform.updateMaintenanceSettings(user.id, input);
  }

  @Get('settings/marketplace')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Get marketplace settings' })
  getMarketplaceSettings() {
    return this.platform.getMarketplaceSettings();
  }

  @Put('settings/marketplace')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Replace marketplace service prices and policies' })
  updateMarketplaceSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: MarketplaceSettingsDto,
  ) {
    return this.platform.updateMarketplaceSettings(user.id, input);
  }

  @Get('analytics/overview')
  @RequirePermissions('analytics.read')
  @ApiOperation({ summary: 'Get marketplace analytics overview' })
  analyticsOverview() {
    return this.platform.analyticsOverview();
  }

  @Get('analytics/suppliers')
  @RequirePermissions('analytics.read')
  @ApiOperation({ summary: 'Get supplier analytics' })
  analyticsSuppliers() {
    return this.platform.analyticsSuppliers();
  }

  @Get('analytics/orders')
  @RequirePermissions('analytics.read')
  @ApiOperation({ summary: 'Get order analytics' })
  analyticsOrders() {
    return this.platform.analyticsOrders();
  }

  @Get('audit-logs')
  @RequirePermissions('audit.read')
  @ApiOperation({ summary: 'List Admin audit logs' })
  auditLogs(@Query() query: AuditLogQueryDto) {
    return this.platform.listAuditLogs(query);
  }

  @Get('activity-events')
  @RequirePermissions('activity.read')
  @ApiOperation({ summary: 'List recent platform activity' })
  activityEvents(@Query() query: PaginationQueryDto) {
    return this.platform.listActivityEvents(query);
  }
}

@ApiTags('Admin dashboard preferences')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/dashboard-preferences')
export class AdminDashboardPreferencesController {
  constructor(private readonly platform: PlatformOperationsService) {}

  @Get()
  @ApiOperation({ summary: 'Get the current Admin dashboard preferences' })
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.getAdminDashboardPreferences(user);
  }

  @Put()
  @ApiOperation({ summary: 'Replace the current Admin dashboard preferences' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: DashboardPreferencesDto,
  ) {
    return this.platform.updateAdminDashboardPreferences(user, input);
  }
}

@ApiTags('Analytics exports')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('admin/analytics/exports')
export class AnalyticsExportsController {
  constructor(private readonly platform: PlatformOperationsService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('analytics.read')
  @ApiOperation({ summary: 'Create a short-lived analytics CSV export' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: AnalyticsExportDto,
  ) {
    return this.platform.createAnalyticsExport(user.id, input);
  }

  @Get(':exportId/download')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="waradly-analytics.csv"')
  @ApiOperation({ summary: 'Download an owned or authorized analytics export' })
  @ApiParam({ name: 'exportId', format: 'uuid' })
  download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('exportId', ParseUUIDPipe) exportId: string,
  ) {
    return this.platform.downloadAnalyticsExport(user, exportId);
  }

  @Get(':exportId')
  @ApiOperation({ summary: 'Get an owned or authorized analytics export' })
  @ApiParam({ name: 'exportId', format: 'uuid' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('exportId', ParseUUIDPipe) exportId: string,
  ) {
    return this.platform.getAnalyticsExport(user, exportId);
  }
}

@ApiTags('Supplier platform')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('supplier')
export class SupplierPlatformController {
  constructor(private readonly platform: PlatformOperationsService) {}

  @Get('analytics/overview')
  @ApiOperation({ summary: 'Get plan-entitled supplier analytics' })
  analyticsOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.analyticsSupplierOverview(user.id);
  }

  @Get('dashboard-preferences')
  @ApiOperation({ summary: 'Get supplier dashboard preferences' })
  getDashboardPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.platform.getSupplierDashboardPreferences(user.id);
  }

  @Put('dashboard-preferences')
  @ApiOperation({ summary: 'Replace supplier dashboard preferences' })
  updateDashboardPreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: DashboardPreferencesDto,
  ) {
    return this.platform.updateSupplierDashboardPreferences(user.id, input);
  }
}
