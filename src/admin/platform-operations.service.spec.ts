import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformOperationsService } from './platform-operations.service';

describe('PlatformOperationsService', () => {
  it('does not report maintenance as active before its scheduled start', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      isEnabled: true,
      publicMessage: 'Scheduled maintenance',
      startsAt: new Date(Date.now() + 60_000),
    });
    const prisma = {
      maintenanceSettings: { findUnique },
    } as unknown as PrismaService;
    const service = new PlatformOperationsService(prisma);

    await expect(service.getPublicMaintenance()).resolves.toMatchObject({
      data: { isEnabled: false, publicMessage: 'Scheduled maintenance' },
    });
  });

  it('does not accept acknowledgements for announcements that do not require them', async () => {
    const upsert = jest.fn();
    const prisma = {
      announcement: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'announcement-id',
          requiresAcknowledgement: false,
        }),
      },
      announcementAcknowledgement: { upsert },
    } as unknown as PrismaService;
    const service = new PlatformOperationsService(prisma);

    await expect(
      service.acknowledgeAnnouncement('user-id', 'announcement-id'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });
});
