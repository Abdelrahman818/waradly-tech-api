import { ForbiddenException } from '@nestjs/common';
import { DisputeStatus } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CloudinaryService } from '../media/cloudinary.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { DisputesService } from './disputes.service';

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
  return new DisputesService(
    prisma as PrismaService,
    {} as CloudinaryService,
    {
      createInTransaction: jest.fn().mockResolvedValue(null),
    } as unknown as NotificationsService,
  );
}

describe('DisputesService', () => {
  it('does not disclose a dispute to a nonparticipant without order permission', async () => {
    const prisma = {
      orderDispute: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'dispute-id',
          status: DisputeStatus.OPEN,
          openedByUserId: 'owner-id',
          order: {
            orderNumber: 'ORD-1',
            customerId: 'customer-id',
            supplier: { ownerUserId: 'supplier-owner-id' },
          },
        }),
      },
      adminUserRole: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = createService(prisma);

    await expect(service.get(user, 'dispute-id')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('requires an order participant to open a dispute', async () => {
    const transaction = jest.fn();
    const prisma = {
      order: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'order-id',
          status: 'DELIVERED',
          customerId: 'customer-id',
          supplier: {
            ownerUserId: 'supplier-owner-id',
            businessName: 'Supplier',
          },
        }),
      },
      $transaction: transaction,
    };
    const service = createService(prisma);

    await expect(
      service.open(user, 'ORD-1', { reason: 'Item was damaged' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction).not.toHaveBeenCalled();
  });
});
