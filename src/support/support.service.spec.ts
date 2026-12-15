import { ConflictException, ForbiddenException } from '@nestjs/common';
import { SupportTicketStatus } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CloudinaryService } from '../media/cloudinary.service';
import { MediaPurpose } from '../media/dto/create-upload-signature.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SupportService } from './support.service';

const user: AuthenticatedUser = {
  id: 'user-id',
  firebaseUid: 'firebase-user-id',
  email: null,
  phone: null,
  fullName: null,
  preferredLanguage: 'en',
  isSuperAdmin: false,
};

function createService(prisma: object, notifications = {}) {
  return new SupportService(
    prisma as PrismaService,
    {} as CloudinaryService,
    {
      createInTransaction: jest.fn().mockResolvedValue(null),
      ...notifications,
    } as unknown as NotificationsService,
  );
}

describe('SupportService', () => {
  it('does not disclose another user ticket', async () => {
    const prisma = {
      supportTicket: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'ticket-id',
          ownerUserId: 'other-user',
          subject: 'Help',
          status: SupportTicketStatus.OPEN,
        }),
      },
      adminUserRole: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = createService(prisma);

    await expect(service.getTicket(user, 'ticket-id')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('prevents customers from adding messages to closed tickets', async () => {
    const create = jest.fn();
    const prisma = {
      supportTicket: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'ticket-id',
          ownerUserId: user.id,
          subject: 'Help',
          status: SupportTicketStatus.CLOSED,
        }),
      },
      supportTicketMessage: { create },
    };
    const service = createService(prisma);

    await expect(
      service.addMessage(user, 'ticket-id', { body: 'Follow-up' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(create).not.toHaveBeenCalled();
  });

  it('accepts only a user-owned private support attachment', async () => {
    const mediaAssetFindFirst = jest.fn().mockResolvedValue(null);
    const transaction = jest.fn();
    const prisma = {
      supportTicket: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'ticket-id',
          ownerUserId: user.id,
          subject: 'Help',
          status: SupportTicketStatus.OPEN,
        }),
      },
      mediaAsset: { findFirst: mediaAssetFindFirst },
      $transaction: transaction,
    };
    const service = createService(prisma);

    await expect(
      service.attachFile(user, 'ticket-id', { assetId: 'asset-id' }),
    ).rejects.toThrow('Private support attachment asset not found');
    expect(mediaAssetFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'asset-id',
          ownerUserId: user.id,
          purpose: MediaPurpose.SUPPORT_ATTACHMENT,
          deliveryType: 'authenticated',
        },
      }),
    );
    expect(transaction).not.toHaveBeenCalled();
  });
});
