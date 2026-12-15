import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { NotificationCategory, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  NotificationsQueryDto,
  UpdateNotificationPreferencesDto,
} from './dto/notifications.dto';

export interface CreateNotificationInput {
  recipientUserId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  isCritical?: boolean;
}

const preferenceSelect = {
  userId: true,
  orderUpdatesEnabled: true,
  paymentUpdatesEnabled: true,
  securityAlertsEnabled: true,
  supportUpdatesEnabled: true,
  marketingEnabled: true,
  systemUpdatesEnabled: true,
  updatedAt: true,
} satisfies Prisma.NotificationPreferenceSelect;

const retentionMilliseconds = 30 * 24 * 60 * 60 * 1000;
const cleanupIntervalMilliseconds = 60 * 1000;

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private cleanupTimer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.pruneExpired();
    this.cleanupTimer = setInterval(() => {
      void this.pruneExpired().catch((error: unknown) => {
        this.logger.error(
          'Failed to remove expired notifications',
          error instanceof Error ? error.stack : String(error),
        );
      });
    }, cleanupIntervalMilliseconds);
    this.cleanupTimer.unref();
  }

  onModuleDestroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
  }

  async create(input: CreateNotificationInput) {
    return this.createWithClient(this.prisma, input);
  }

  async createInTransaction(
    transaction: Prisma.TransactionClient,
    input: CreateNotificationInput,
  ) {
    return this.createWithClient(transaction, input);
  }

  private async createWithClient(
    client: PrismaService | Prisma.TransactionClient,
    input: CreateNotificationInput,
  ) {
    const isCritical = input.isCritical ?? false;
    if (!isCritical) {
      const preferences = await client.notificationPreference.findUnique({
        where: { userId: input.recipientUserId },
        select: preferenceSelect,
      });
      if (preferences && !this.isCategoryEnabled(preferences, input.category)) {
        return null;
      }
    }

    const createdAt = new Date();
    return client.notification.create({
      data: {
        recipientUserId: input.recipientUserId,
        category: input.category,
        title: input.title,
        body: input.body,
        isCritical,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + retentionMilliseconds),
      },
    });
  }

  async list(userId: string, query: NotificationsQueryDto) {
    const now = new Date();
    await this.pruneExpired(now);
    const where: Prisma.NotificationWhereInput = {
      recipientUserId: userId,
      expiresAt: { gt: now },
      ...(query.unreadOnly ? { readAt: null } : {}),
    };
    const [notifications, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        select: {
          id: true,
          category: true,
          title: true,
          body: true,
          isCritical: true,
          readAt: true,
          expiresAt: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return this.paginated(
      'Notifications retrieved',
      notifications,
      query,
      total,
    );
  }

  async unreadCount(userId: string) {
    const now = new Date();
    await this.pruneExpired(now);
    const count = await this.prisma.notification.count({
      where: {
        recipientUserId: userId,
        readAt: null,
        expiresAt: { gt: now },
      },
    });
    return this.response('Unread notification count retrieved', { count });
  }

  async markRead(userId: string, notificationId: string) {
    const now = new Date();
    const notification = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        recipientUserId: userId,
        expiresAt: { gt: now },
      },
      select: { id: true, readAt: true },
    });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    const updated =
      notification.readAt ??
      (
        await this.prisma.notification.update({
          where: { id: notificationId },
          data: { readAt: now },
          select: { readAt: true },
        })
      ).readAt;
    return this.response('Notification marked as read', {
      id: notification.id,
      readAt: updated,
    });
  }

  async markAllRead(userId: string) {
    const now = new Date();
    const result = await this.prisma.notification.updateMany({
      where: {
        recipientUserId: userId,
        readAt: null,
        expiresAt: { gt: now },
      },
      data: { readAt: now },
    });
    return this.response('Notifications marked as read', {
      updatedCount: result.count,
    });
  }

  async getPreferences(userId: string) {
    const preferences = await this.prisma.notificationPreference
      .upsert({
        where: { userId },
        create: { userId },
        update: {},
        select: preferenceSelect,
      })
      .catch(async (error: unknown) => {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
        const existing = await this.prisma.notificationPreference.findUnique({
          where: { userId },
          select: preferenceSelect,
        });
        if (!existing) {
          throw error;
        }
        return existing;
      });
    return this.response('Notification preferences retrieved', preferences);
  }

  async updatePreferences(
    userId: string,
    input: UpdateNotificationPreferencesDto,
  ) {
    const data = this.preferenceChanges(input);
    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'At least one notification preference is required',
      );
    }
    const preferences = await this.prisma.notificationPreference
      .upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
        select: preferenceSelect,
      })
      .catch((error: unknown) => {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
        return this.prisma.notificationPreference.update({
          where: { userId },
          data,
          select: preferenceSelect,
        });
      });
    return this.response('Notification preferences updated', preferences);
  }

  private isUniqueConstraintError(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }

  async pruneExpired(now = new Date()) {
    return this.prisma.notification.deleteMany({
      where: { expiresAt: { lte: now } },
    });
  }

  private preferenceChanges(input: UpdateNotificationPreferencesDto) {
    return {
      ...(input.orderUpdatesEnabled !== undefined
        ? { orderUpdatesEnabled: input.orderUpdatesEnabled }
        : {}),
      ...(input.paymentUpdatesEnabled !== undefined
        ? { paymentUpdatesEnabled: input.paymentUpdatesEnabled }
        : {}),
      ...(input.securityAlertsEnabled !== undefined
        ? { securityAlertsEnabled: input.securityAlertsEnabled }
        : {}),
      ...(input.supportUpdatesEnabled !== undefined
        ? { supportUpdatesEnabled: input.supportUpdatesEnabled }
        : {}),
      ...(input.marketingEnabled !== undefined
        ? { marketingEnabled: input.marketingEnabled }
        : {}),
      ...(input.systemUpdatesEnabled !== undefined
        ? { systemUpdatesEnabled: input.systemUpdatesEnabled }
        : {}),
    };
  }

  private isCategoryEnabled(
    preferences: Prisma.NotificationPreferenceGetPayload<{
      select: typeof preferenceSelect;
    }>,
    category: NotificationCategory,
  ) {
    switch (category) {
      case NotificationCategory.ORDER:
        return preferences.orderUpdatesEnabled;
      case NotificationCategory.PAYMENT:
        return preferences.paymentUpdatesEnabled;
      case NotificationCategory.SECURITY:
        return preferences.securityAlertsEnabled;
      case NotificationCategory.SUPPORT:
        return preferences.supportUpdatesEnabled;
      case NotificationCategory.MARKETING:
        return preferences.marketingEnabled;
      case NotificationCategory.SYSTEM:
        return preferences.systemUpdatesEnabled;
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
