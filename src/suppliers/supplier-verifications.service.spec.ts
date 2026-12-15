import { BadRequestException, ConflictException } from '@nestjs/common';
import { SupplierVerificationStatus } from '@prisma/client';
import { CloudinaryService } from '../media/cloudinary.service';
import { PrismaService } from '../prisma/prisma.service';
import { SupplierVerificationsService } from './supplier-verifications.service';

describe('SupplierVerificationsService', () => {
  it('rejects a document that is not an owned, unused private verification asset', async () => {
    const createVerification = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      mediaAsset: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      supplierVerification: {
        create: createVerification,
      },
    } as unknown as PrismaService;
    const service = new SupplierVerificationsService(
      prisma,
      {} as CloudinaryService,
    );

    await expect(
      service.create('owner-id', {
        documentAssetId: 'asset-id',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createVerification).not.toHaveBeenCalled();
  });

  it('requires a reason before rejecting a verification', async () => {
    const executeTransaction = jest.fn();
    const prisma = {
      $transaction: executeTransaction,
    } as unknown as PrismaService;
    const service = new SupplierVerificationsService(
      prisma,
      {} as CloudinaryService,
    );

    await expect(
      service.decide('verification-id', 'reviewer-id', {
        approved: false,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(executeTransaction).not.toHaveBeenCalled();
  });

  it('approves identity without activating the paid verification badge', async () => {
    const adminVerification = {
      id: 'verification-id',
      documentType: 'NATIONAL_ID',
      status: SupplierVerificationStatus.APPROVED,
      reviewedByUserId: 'reviewer-id',
      reviewedBy: { id: 'reviewer-id', fullName: 'Reviewer' },
      reviewedAt: new Date(),
      reviewReason: null,
      revokedByUserId: null,
      revokedBy: null,
      revokedAt: null,
      revocationReason: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      supplier: {
        id: 'supplier-id',
        businessName: 'Supplier',
        username: 'supplier',
        status: 'APPROVED',
        isVerified: false,
        verifiedUntil: null,
      },
      documentAsset: {
        id: 'asset-id',
        publicId: 'private/document-id',
        resourceType: 'raw',
        deliveryType: 'authenticated',
        format: 'pdf',
        bytes: 42,
        createdAt: new Date(),
      },
    };
    type UpdateVerificationArgs = {
      where: {
        id: string;
        status: SupplierVerificationStatus;
      };
      data: {
        status: SupplierVerificationStatus;
        reviewedByUserId: string;
      };
    };
    const updateVerification = jest
      .fn<Promise<{ count: number }>, [UpdateVerificationArgs]>()
      .mockResolvedValue({ count: 1 });
    const updateSupplier = jest.fn();
    const transaction = {
      supplierVerification: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'verification-id',
          supplierId: 'supplier-id',
          status: SupplierVerificationStatus.PENDING,
        }),
        updateMany: updateVerification,
      },
      supplier: { update: updateSupplier },
      $queryRaw: jest.fn(),
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
      supplierVerification: {
        findUnique: jest.fn().mockResolvedValue(adminVerification),
      },
    } as unknown as PrismaService;
    const service = new SupplierVerificationsService(
      prisma,
      {} as CloudinaryService,
    );

    const result = await service.decide('verification-id', 'reviewer-id', {
      approved: true,
    });

    const update = updateVerification.mock.calls[0][0];
    expect(update.where).toEqual({
      id: 'verification-id',
      status: SupplierVerificationStatus.PENDING,
    });
    expect(update.data.status).toBe(SupplierVerificationStatus.APPROVED);
    expect(update.data.reviewedByUserId).toBe('reviewer-id');
    expect(updateSupplier).toHaveBeenCalledWith({
      where: { id: 'supplier-id' },
      data: { isVerified: false, verifiedUntil: null },
    });
    expect(result.data).not.toHaveProperty('document.publicId');
  });

  it('rejects attempts to decide a verification that is no longer pending', async () => {
    const transaction = {
      supplierVerification: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'verification-id',
          supplierId: 'supplier-id',
          status: SupplierVerificationStatus.REJECTED,
        }),
        updateMany: jest.fn(),
      },
      supplier: { update: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new SupplierVerificationsService(
      prisma,
      {} as CloudinaryService,
    );

    await expect(
      service.decide('verification-id', 'reviewer-id', {
        approved: true,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.supplier.update).not.toHaveBeenCalled();
  });
});
