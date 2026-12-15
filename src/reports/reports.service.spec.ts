import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ReportTargetType } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CloudinaryService } from '../media/cloudinary.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReportsService } from './reports.service';

const user: AuthenticatedUser = {
  id: 'user-id',
  firebaseUid: 'firebase-user-id',
  email: null,
  phone: null,
  fullName: null,
  preferredLanguage: 'en',
  isSuperAdmin: false,
};

function createService(prisma: object) {
  return new ReportsService(
    prisma as PrismaService,
    {} as CloudinaryService,
    {
      createInTransaction: jest.fn().mockResolvedValue(null),
    } as unknown as NotificationsService,
  );
}

describe('ReportsService', () => {
  it('rejects reporting the user own supplier profile', async () => {
    const create = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ ownerUserId: user.id }),
      },
      contentReport: { create },
    };
    const service = createService(prisma);

    await expect(
      service.create(user, {
        targetType: ReportTargetType.SUPPLIER,
        targetId: 'supplier-id',
        reason: 'Policy violation',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(create).not.toHaveBeenCalled();
  });

  it('does not accept reports for unavailable content', async () => {
    const create = jest.fn();
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue(null) },
      contentReport: { create },
    };
    const service = createService(prisma);

    await expect(
      service.create(user, {
        targetType: ReportTargetType.PRODUCT,
        targetId: 'product-id',
        reason: 'Misleading listing',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(create).not.toHaveBeenCalled();
  });
});
