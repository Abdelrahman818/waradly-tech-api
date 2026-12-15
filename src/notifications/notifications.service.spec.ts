import { NotFoundException } from '@nestjs/common';
import { NotificationCategory, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  it('does not send disabled categories unless the notice is critical', async () => {
    const preferenceFindUnique = jest.fn().mockResolvedValue({
      userId: 'user-id',
      orderUpdatesEnabled: true,
      paymentUpdatesEnabled: true,
      securityAlertsEnabled: false,
      supportUpdatesEnabled: true,
      marketingEnabled: true,
      systemUpdatesEnabled: true,
      updatedAt: new Date(),
    });
    type CreateArgs = {
      data: Prisma.NotificationUncheckedCreateInput & {
        createdAt: Date;
        expiresAt: Date;
      };
    };
    const create = jest
      .fn<Promise<unknown>, [CreateArgs]>()
      .mockImplementation(({ data }) => Promise.resolve(data));
    const prisma = {
      notificationPreference: { findUnique: preferenceFindUnique },
      notification: { create },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);
    const input = {
      recipientUserId: 'user-id',
      category: NotificationCategory.SECURITY,
      title: 'Security alert',
      body: 'A new sign-in was detected',
    };

    await expect(service.create(input)).resolves.toBeNull();
    await service.create({ ...input, isCritical: true });

    expect(create).toHaveBeenCalledTimes(1);
    const data = create.mock.calls[0][0].data;
    expect(data.isCritical).toBe(true);
    expect(data.expiresAt.getTime() - data.createdAt.getTime()).toBe(
      30 * 24 * 60 * 60 * 1000,
    );
  });

  it('scopes read access to the recipient', async () => {
    type FindArgs = {
      where: Prisma.NotificationWhereInput;
      select: Prisma.NotificationSelect;
    };
    const findFirst = jest
      .fn<Promise<unknown>, [FindArgs]>()
      .mockResolvedValue(null);
    const update = jest.fn();
    const prisma = {
      notification: { findFirst, update },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(
      service.markRead('other-user', 'notification-id'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'notification-id',
      recipientUserId: 'other-user',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('purges notifications whose retention period has expired', async () => {
    const deleteMany = jest.fn().mockResolvedValue({ count: 2 });
    const prisma = {
      notification: { deleteMany },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);
    const now = new Date('2026-12-05T00:00:00.000Z');

    await service.pruneExpired(now);

    expect(deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lte: now } },
    });
  });

  it('returns preferences when concurrent initialization wins the unique insert', async () => {
    const preferences = {
      userId: 'user-id',
      orderUpdatesEnabled: true,
      paymentUpdatesEnabled: true,
      securityAlertsEnabled: true,
      supportUpdatesEnabled: true,
      marketingEnabled: true,
      systemUpdatesEnabled: true,
      updatedAt: new Date(),
    };
    const upsert = jest.fn().mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const findUnique = jest.fn().mockResolvedValue(preferences);
    const prisma = {
      notificationPreference: { upsert, findUnique },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(service.getPreferences('user-id')).resolves.toMatchObject({
      success: true,
      data: preferences,
    });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-id' } }),
    );
  });

  it('applies preference changes when another request creates the row first', async () => {
    const preferences = {
      userId: 'user-id',
      orderUpdatesEnabled: false,
      paymentUpdatesEnabled: true,
      securityAlertsEnabled: true,
      supportUpdatesEnabled: true,
      marketingEnabled: true,
      systemUpdatesEnabled: true,
      updatedAt: new Date(),
    };
    const upsert = jest.fn().mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const update = jest.fn().mockResolvedValue(preferences);
    const prisma = {
      notificationPreference: { upsert, update },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(
      service.updatePreferences('user-id', { orderUpdatesEnabled: false }),
    ).resolves.toMatchObject({ success: true, data: preferences });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-id' },
        data: { orderUpdatesEnabled: false },
      }),
    );
  });
});
