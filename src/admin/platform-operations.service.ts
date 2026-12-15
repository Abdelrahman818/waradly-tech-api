import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  AnalyticsExportType,
  DashboardAudience,
  Prisma,
  ProductStatus,
  SupplierStatus,
  SupplierSubscriptionStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AnalyticsExportDto,
  AnnouncementsQueryDto,
  AuditLogQueryDto,
  CreateAnnouncementDto,
  CreateBannerDto,
  DashboardPreferencesDto,
  MaintenanceSettingsDto,
  MarketplaceSettingsDto,
  UpdateAnnouncementDto,
  UpdateBannerDto,
} from './dto/platform-operations.dto';

const globalSettingsId = 'global';
const analyticsExportTtlMilliseconds = 5 * 60 * 1000;
const maxExportRows = 10_000;

@Injectable()
export class PlatformOperationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublicAnnouncements() {
    const now = new Date();
    const announcements = await this.prisma.announcement.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: {
        id: true,
        title: true,
        body: true,
        severity: true,
        requiresAcknowledgement: true,
        startsAt: true,
        endsAt: true,
      },
      orderBy: [{ severity: 'desc' }, { startsAt: 'desc' }],
    });
    return this.response('Active announcements retrieved', announcements);
  }

  async acknowledgeAnnouncement(userId: string, announcementId: string) {
    const now = new Date();
    const announcement = await this.prisma.announcement.findFirst({
      where: {
        id: announcementId,
        isActive: true,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { id: true, requiresAcknowledgement: true },
    });
    if (!announcement) {
      throw new NotFoundException('Active announcement not found');
    }
    if (!announcement.requiresAcknowledgement) {
      throw new BadRequestException(
        'This announcement does not require acknowledgement',
      );
    }
    const acknowledgement =
      await this.prisma.announcementAcknowledgement.upsert({
        where: {
          announcementId_userId: { announcementId, userId },
        },
        create: { announcementId, userId },
        update: {},
        select: { announcementId: true, acknowledgedAt: true },
      });
    return this.response('Announcement acknowledged', acknowledgement);
  }

  async getPublicMaintenance() {
    const settings = await this.prisma.maintenanceSettings.findUnique({
      where: { id: globalSettingsId },
      select: { isEnabled: true, publicMessage: true, startsAt: true },
    });
    return this.response(
      'Maintenance status retrieved',
      settings
        ? {
            ...settings,
            isEnabled:
              settings.isEnabled &&
              (!settings.startsAt || settings.startsAt <= new Date()),
          }
        : { isEnabled: false, publicMessage: null, startsAt: null },
    );
  }

  async listAnnouncements(query: AnnouncementsQueryDto) {
    const where: Prisma.AnnouncementWhereInput =
      query.isActive === undefined ? {} : { isActive: query.isActive };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.announcement.findMany({
        where,
        include: {
          createdBy: { select: { id: true, fullName: true } },
          _count: { select: { acknowledgements: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.announcement.count({ where }),
    ]);
    return this.paginated('Announcements retrieved', items, query, total);
  }

  async createAnnouncement(userId: string, input: CreateAnnouncementDto) {
    const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
    const endsAt = input.endsAt ? new Date(input.endsAt) : null;
    this.validateWindow(startsAt, endsAt);
    const announcement = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.announcement.create({
        data: {
          title: input.title.trim(),
          body: input.body.trim(),
          severity: input.severity,
          requiresAcknowledgement: input.requiresAcknowledgement,
          isActive: input.isActive,
          startsAt,
          endsAt,
          createdByUserId: userId,
        },
      });
      await this.recordAdminAction(transaction, userId, {
        action: 'announcement.created',
        resourceType: 'announcement',
        resourceId: created.id,
        summary: `Created announcement "${created.title}"`,
      });
      return created;
    });
    return this.response('Announcement created', announcement);
  }

  async updateAnnouncement(
    userId: string,
    announcementId: string,
    input: UpdateAnnouncementDto,
  ) {
    const current = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
      select: { id: true, title: true, startsAt: true, endsAt: true },
    });
    if (!current) {
      throw new NotFoundException('Announcement not found');
    }
    const startsAt = input.startsAt
      ? new Date(input.startsAt)
      : current.startsAt;
    const endsAt =
      input.endsAt === undefined
        ? current.endsAt
        : input.endsAt
          ? new Date(input.endsAt)
          : null;
    this.validateWindow(startsAt, endsAt);
    const updated = await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.announcement.update({
        where: { id: announcementId },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.body !== undefined ? { body: input.body.trim() } : {}),
          ...(input.severity !== undefined ? { severity: input.severity } : {}),
          ...(input.requiresAcknowledgement !== undefined
            ? { requiresAcknowledgement: input.requiresAcknowledgement }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.startsAt !== undefined ? { startsAt } : {}),
          ...(input.endsAt !== undefined ? { endsAt } : {}),
        },
      });
      await this.recordAdminAction(transaction, userId, {
        action: 'announcement.updated',
        resourceType: 'announcement',
        resourceId: announcementId,
        summary: `Updated announcement "${result.title}"`,
      });
      return result;
    });
    return this.response('Announcement updated', updated);
  }

  async deleteAnnouncement(userId: string, announcementId: string) {
    const current = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
      select: { id: true, title: true },
    });
    if (!current) {
      throw new NotFoundException('Announcement not found');
    }
    const updated = await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.announcement.update({
        where: { id: announcementId },
        data: { isActive: false },
        select: { id: true, isActive: true },
      });
      await this.recordAdminAction(transaction, userId, {
        action: 'announcement.deactivated',
        resourceType: 'announcement',
        resourceId: announcementId,
        summary: `Deactivated announcement "${current.title}"`,
      });
      return result;
    });
    return this.response('Announcement deactivated', updated);
  }

  async listBanners(query: PaginationQueryDto) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.banner.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.banner.count(),
    ]);
    return this.paginated('Banners retrieved', items, query, total);
  }

  async createBanner(userId: string, input: CreateBannerDto) {
    const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
    const endsAt = input.endsAt ? new Date(input.endsAt) : null;
    this.validateWindow(startsAt, endsAt);
    const banner = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.banner.create({
        data: {
          title: input.title.trim(),
          imageUrl: input.imageUrl,
          altText: input.altText.trim(),
          targetUrl: input.targetUrl || null,
          isActive: input.isActive,
          sortOrder: input.sortOrder,
          startsAt,
          endsAt,
          createdByUserId: userId,
        },
      });
      await this.recordAdminAction(transaction, userId, {
        action: 'banner.created',
        resourceType: 'banner',
        resourceId: created.id,
        summary: `Created banner "${created.title}"`,
      });
      return created;
    });
    return this.response('Banner created', banner);
  }

  async updateBanner(userId: string, bannerId: string, input: UpdateBannerDto) {
    const current = await this.prisma.banner.findUnique({
      where: { id: bannerId },
      select: { id: true, startsAt: true, endsAt: true },
    });
    if (!current) {
      throw new NotFoundException('Banner not found');
    }
    const startsAt = input.startsAt
      ? new Date(input.startsAt)
      : current.startsAt;
    const endsAt =
      input.endsAt === undefined
        ? current.endsAt
        : input.endsAt
          ? new Date(input.endsAt)
          : null;
    this.validateWindow(startsAt, endsAt);
    const updated = await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.banner.update({
        where: { id: bannerId },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
          ...(input.altText !== undefined
            ? { altText: input.altText.trim() }
            : {}),
          ...(input.targetUrl !== undefined
            ? { targetUrl: input.targetUrl || null }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined
            ? { sortOrder: input.sortOrder }
            : {}),
          ...(input.startsAt !== undefined ? { startsAt } : {}),
          ...(input.endsAt !== undefined ? { endsAt } : {}),
        },
      });
      await this.recordAdminAction(transaction, userId, {
        action: 'banner.updated',
        resourceType: 'banner',
        resourceId: bannerId,
        summary: `Updated banner "${result.title}"`,
      });
      return result;
    });
    return this.response('Banner updated', updated);
  }

  async deleteBanner(userId: string, bannerId: string) {
    const current = await this.prisma.banner.findUnique({
      where: { id: bannerId },
      select: { title: true },
    });
    if (!current) {
      throw new NotFoundException('Banner not found');
    }
    await this.prisma.$transaction(async (transaction) => {
      await transaction.banner.delete({ where: { id: bannerId } });
      await this.recordAdminAction(transaction, userId, {
        action: 'banner.deleted',
        resourceType: 'banner',
        resourceId: bannerId,
        summary: `Deleted banner "${current.title}"`,
      });
    });
    return this.response('Banner deleted', { id: bannerId, deleted: true });
  }

  async getMaintenanceSettings() {
    const settings = await this.prisma.maintenanceSettings.upsert({
      where: { id: globalSettingsId },
      create: { id: globalSettingsId },
      update: {},
    });
    return this.response('Maintenance settings retrieved', settings);
  }

  async updateMaintenanceSettings(
    userId: string,
    input: MaintenanceSettingsDto,
  ) {
    const settings = await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.maintenanceSettings.upsert({
        where: { id: globalSettingsId },
        create: {
          id: globalSettingsId,
          isEnabled: input.isEnabled,
          publicMessage: input.publicMessage?.trim() || null,
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          updatedByUserId: userId,
        },
        update: {
          isEnabled: input.isEnabled,
          publicMessage: input.publicMessage?.trim() || null,
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          updatedByUserId: userId,
        },
      });
      await this.recordAdminAction(transaction, userId, {
        action: 'settings.maintenance.updated',
        resourceType: 'maintenance_settings',
        resourceId: globalSettingsId,
        summary: `Maintenance mode ${input.isEnabled ? 'enabled' : 'disabled'}`,
      });
      return updated;
    });
    return this.response('Maintenance settings updated', settings);
  }

  async getMarketplaceSettings() {
    const settings = await this.prisma.marketplaceSettings.upsert({
      where: { id: globalSettingsId },
      create: { id: globalSettingsId },
      update: {},
      select: {
        id: true,
        promotionPrice: true,
        verificationMonthlyPrice: true,
        subscriptionGraceDays: true,
        updatedByUserId: true,
        updatedAt: true,
      },
    });
    return this.response('Marketplace settings retrieved', settings);
  }

  async updateMarketplaceSettings(
    userId: string,
    input: MarketplaceSettingsDto,
  ) {
    const settings = await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.marketplaceSettings.upsert({
        where: { id: globalSettingsId },
        create: { id: globalSettingsId, ...input, updatedByUserId: userId },
        update: { ...input, updatedByUserId: userId },
        select: {
          id: true,
          promotionPrice: true,
          verificationMonthlyPrice: true,
          subscriptionGraceDays: true,
          updatedByUserId: true,
          updatedAt: true,
        },
      });
      await this.recordAdminAction(transaction, userId, {
        action: 'settings.marketplace.updated',
        resourceType: 'marketplace_settings',
        resourceId: globalSettingsId,
        summary: 'Updated marketplace prices and subscription grace period',
      });
      return updated;
    });
    return this.response('Marketplace settings updated', settings);
  }

  async getAdminDashboardPreferences(user: AuthenticatedUser) {
    await this.requireAdminAccount(user);
    return this.getDashboardPreference(user.id, DashboardAudience.ADMIN);
  }

  async updateAdminDashboardPreferences(
    user: AuthenticatedUser,
    input: DashboardPreferencesDto,
  ) {
    await this.requireAdminAccount(user);
    return this.updateDashboardPreference(
      user.id,
      DashboardAudience.ADMIN,
      input,
    );
  }

  async getSupplierDashboardPreferences(userId: string) {
    await this.requireSupplier(userId);
    return this.getDashboardPreference(userId, DashboardAudience.SUPPLIER);
  }

  async updateSupplierDashboardPreferences(
    userId: string,
    input: DashboardPreferencesDto,
  ) {
    await this.requireSupplier(userId);
    return this.updateDashboardPreference(
      userId,
      DashboardAudience.SUPPLIER,
      input,
    );
  }

  async analyticsOverview() {
    const [users, suppliers, products, orders, revenue] = await Promise.all([
      this.prisma.user.count({ where: { status: AccountStatus.ACTIVE } }),
      this.prisma.supplier.count({
        where: { status: SupplierStatus.APPROVED },
      }),
      this.prisma.product.count({ where: { status: ProductStatus.PUBLISHED } }),
      this.prisma.order.count(),
      this.prisma.order.aggregate({ _sum: { total: true } }),
    ]);
    return this.response('Analytics overview retrieved', {
      activeUsers: users,
      approvedSuppliers: suppliers,
      publishedProducts: products,
      orders,
      grossOrderValue: revenue._sum.total?.toNumber() ?? 0,
      currency: 'EGP',
    });
  }

  async analyticsSuppliers() {
    const [statuses, suppliers, activeSubscriptions] = await Promise.all([
      this.prisma.supplier.groupBy({
        by: ['status'],
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
      this.prisma.supplier.count(),
      this.prisma.supplierSubscription.count({
        where: {
          status: SupplierSubscriptionStatus.ACTIVE,
          OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
        },
      }),
    ]);
    return this.response('Supplier analytics retrieved', {
      totalSuppliers: suppliers,
      activeSubscriptions,
      byStatus: statuses.map((item) => ({
        status: item.status,
        count: item._count._all,
      })),
    });
  }

  async analyticsOrders() {
    const grouped = await this.prisma.order.groupBy({
      by: ['status', 'currency'],
      _count: { _all: true },
      _sum: { total: true },
      orderBy: [{ status: 'asc' }, { currency: 'asc' }],
    });
    return this.response(
      'Order analytics retrieved',
      grouped.map((item) => ({
        status: item.status,
        currency: item.currency,
        count: item._count._all,
        grossValue: item._sum.total?.toNumber() ?? 0,
      })),
    );
  }

  async analyticsSupplierOverview(userId: string) {
    const supplier = await this.requireSupplier(userId);
    const subscription = await this.prisma.supplierSubscription.findFirst({
      where: {
        supplierId: supplier.id,
        status: SupplierSubscriptionStatus.ACTIVE,
        startsAt: { lte: new Date() },
        OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
      },
      select: { id: true },
    });
    if (!subscription) {
      throw new ForbiddenException(
        'An active supplier plan is required for analytics',
      );
    }
    const [products, orders, orderTotals] = await Promise.all([
      this.prisma.product.count({ where: { supplierId: supplier.id } }),
      this.prisma.order.count({ where: { supplierId: supplier.id } }),
      this.prisma.order.aggregate({
        where: { supplierId: supplier.id },
        _sum: { total: true },
      }),
    ]);
    return this.response('Supplier analytics retrieved', {
      products,
      orders,
      grossOrderValue: orderTotals._sum.total?.toNumber() ?? 0,
      currency: 'EGP',
    });
  }

  async createAnalyticsExport(userId: string, input: AnalyticsExportDto) {
    const now = new Date();
    await this.prisma.analyticsExport.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    const rows = await this.exportRows(input.type);
    const csv = this.toCsv(rows);
    const exportRecord = await this.prisma.analyticsExport.create({
      data: {
        requestedByUserId: userId,
        type: input.type,
        content: csv,
        expiresAt: new Date(now.getTime() + analyticsExportTtlMilliseconds),
      },
      select: {
        id: true,
        type: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    return this.response('Analytics export created', {
      ...exportRecord,
      rowCount: Math.max(rows.length - 1, 0),
    });
  }

  async getAnalyticsExport(user: AuthenticatedUser, exportId: string) {
    const exportRecord = await this.requireExportAccess(user, exportId);
    if (exportRecord.expiresAt <= new Date()) {
      throw new NotFoundException('Analytics export has expired');
    }
    return this.response('Analytics export retrieved', {
      id: exportRecord.id,
      type: exportRecord.type,
      status: exportRecord.status,
      expiresAt: exportRecord.expiresAt,
      createdAt: exportRecord.createdAt,
    });
  }

  async downloadAnalyticsExport(user: AuthenticatedUser, exportId: string) {
    const exportRecord = await this.requireExportAccess(user, exportId);
    if (exportRecord.expiresAt <= new Date()) {
      throw new NotFoundException('Analytics export has expired');
    }
    return exportRecord.content;
  }

  async listAuditLogs(query: AuditLogQueryDto) {
    const where: Prisma.AdminAuditLogWhereInput = query.action
      ? { action: query.action }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.adminAuditLog.findMany({
        where,
        include: {
          actor: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.adminAuditLog.count({ where }),
    ]);
    return this.paginated('Admin audit logs retrieved', items, query, total);
  }

  async listActivityEvents(query: PaginationQueryDto) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityEvent.findMany({
        include: { actor: { select: { id: true, fullName: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.activityEvent.count(),
    ]);
    return this.paginated('Activity events retrieved', items, query, total);
  }

  private async getDashboardPreference(
    userId: string,
    audience: DashboardAudience,
  ) {
    const preference = await this.prisma.dashboardPreference.upsert({
      where: { userId_audience: { userId, audience } },
      create: { userId, audience, preferences: { widgets: [] } },
      update: {},
    });
    return this.response(
      'Dashboard preferences retrieved',
      preference.preferences,
    );
  }

  private async updateDashboardPreference(
    userId: string,
    audience: DashboardAudience,
    input: DashboardPreferencesDto,
  ) {
    const preference = await this.prisma.dashboardPreference.upsert({
      where: { userId_audience: { userId, audience } },
      create: { userId, audience, preferences: input.preferences },
      update: { preferences: input.preferences },
    });
    return this.response(
      'Dashboard preferences updated',
      preference.preferences,
    );
  }

  private async requireAdminAccount(user: AuthenticatedUser) {
    if (user.isSuperAdmin) {
      return;
    }
    const count = await this.prisma.adminUserRole.count({
      where: { userId: user.id },
    });
    if (count === 0) {
      throw new ForbiddenException('Admin account is required');
    }
  }

  private async requireSupplier(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: {
        ownerUserId: userId,
        status: SupplierStatus.APPROVED,
        owner: { is: { status: AccountStatus.ACTIVE, deletedAt: null } },
      },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Approved supplier profile not found');
    }
    return supplier;
  }

  private async requireExportAccess(user: AuthenticatedUser, exportId: string) {
    const exportRecord = await this.prisma.analyticsExport.findUnique({
      where: { id: exportId },
    });
    if (!exportRecord) {
      throw new NotFoundException('Analytics export not found');
    }
    if (exportRecord.requestedByUserId !== user.id) {
      if (!user.isSuperAdmin) {
        const assignments = await this.prisma.adminUserRole.findMany({
          where: { userId: user.id },
          select: {
            role: {
              select: {
                permissions: {
                  select: { permission: { select: { key: true } } },
                },
              },
            },
          },
        });
        const allowed = assignments.some((assignment) =>
          assignment.role.permissions.some(
            ({ permission }) => permission.key === 'analytics.read',
          ),
        );
        if (!allowed) {
          throw new ForbiddenException('Analytics permission is required');
        }
      }
    }
    return exportRecord;
  }

  private async exportRows(type: AnalyticsExportType): Promise<string[][]> {
    switch (type) {
      case AnalyticsExportType.ORDERS: {
        const items = await this.prisma.order.findMany({
          select: {
            orderNumber: true,
            status: true,
            total: true,
            currency: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: maxExportRows,
        });
        return [
          ['order_number', 'status', 'total', 'currency', 'created_at'],
          ...items.map((item) => [
            item.orderNumber,
            item.status,
            item.total.toString(),
            item.currency,
            item.createdAt.toISOString(),
          ]),
        ];
      }
      case AnalyticsExportType.SUPPLIERS: {
        const items = await this.prisma.supplier.findMany({
          select: {
            businessName: true,
            username: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: maxExportRows,
        });
        return [
          ['business_name', 'username', 'status', 'created_at'],
          ...items.map((item) => [
            item.businessName,
            item.username,
            item.status,
            item.createdAt.toISOString(),
          ]),
        ];
      }
      case AnalyticsExportType.CUSTOMERS: {
        const items = await this.prisma.user.findMany({
          where: { customerProfile: { isNot: null } },
          select: { fullName: true, email: true, phone: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: maxExportRows,
        });
        return [
          ['full_name', 'email', 'phone', 'created_at'],
          ...items.map((item) => [
            item.fullName ?? '',
            item.email ?? '',
            item.phone ?? '',
            item.createdAt.toISOString(),
          ]),
        ];
      }
    }
  }

  private toCsv(rows: string[][]) {
    return rows
      .map((row) =>
        row.map((value) => `"${value.replace(/"/g, '""')}"`).join(','),
      )
      .join('\r\n');
  }

  private async recordAdminAction(
    transaction: Prisma.TransactionClient,
    actorUserId: string,
    input: {
      action: string;
      resourceType: string;
      resourceId: string;
      summary: string;
    },
  ) {
    await transaction.adminAuditLog.create({
      data: {
        actorUserId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
      },
    });
    await transaction.activityEvent.create({
      data: {
        actorUserId,
        eventType: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        summary: input.summary,
      },
    });
  }

  private validateWindow(startsAt: Date, endsAt: Date | null) {
    if (endsAt && endsAt <= startsAt) {
      throw new BadRequestException('End time must be after start time');
    }
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }

  private paginated<T>(
    message: string,
    data: T[],
    query: Pick<PaginationQueryDto, 'page' | 'pageSize'>,
    total: number,
  ) {
    return {
      success: true,
      message,
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }
}
