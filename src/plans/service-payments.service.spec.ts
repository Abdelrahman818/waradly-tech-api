import { BadRequestException } from '@nestjs/common';
import {
  Prisma,
  ServicePaymentStatus,
  ServicePaymentType,
  SupplierPromotionStatus,
  SupplierVerificationStatus,
} from '@prisma/client';
import { CloudinaryService } from '../media/cloudinary.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServicePaymentsService } from './service-payments.service';

function createNotificationsServiceMock() {
  return {
    createInTransaction: jest.fn().mockResolvedValue(null),
  } as unknown as NotificationsService;
}

describe('ServicePaymentsService', () => {
  it('uses the configured promotion service price', async () => {
    type CreatePaymentArgs = {
      data: Prisma.ServicePaymentRequestUncheckedCreateInput;
      include: Prisma.ServicePaymentRequestInclude;
    };
    const createPayment = jest
      .fn<Promise<unknown>, [CreatePaymentArgs]>()
      .mockResolvedValue({
        amount: new Prisma.Decimal(425),
        proofAsset: null,
      });
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      supplierPromotion: {
        findFirst: jest.fn().mockResolvedValue({ id: 'promotion-id' }),
      },
      marketplaceSettings: {
        upsert: jest.fn().mockResolvedValue({
          promotionPrice: new Prisma.Decimal(425),
          verificationMonthlyPrice: new Prisma.Decimal(125),
        }),
      },
      servicePaymentRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createPayment,
      },
    } as unknown as PrismaService;
    const service = new ServicePaymentsService(
      prisma,
      {} as CloudinaryService,
      createNotificationsServiceMock(),
    );

    await service.create('owner-id', { promotionId: 'promotion-id' });

    const createArgs = createPayment.mock.calls[0][0];
    expect(createArgs.data.supplierId).toBe('supplier-id');
    expect(createArgs.data.paymentType).toBe(ServicePaymentType.PROMOTION);
    expect(createArgs.data.promotionId).toBe('promotion-id');
    expect(createArgs.data.amount).toEqual(new Prisma.Decimal(425));
    expect(createArgs.data.currency).toBe('EGP');
  });

  it('uses the configured monthly verification price', async () => {
    type CreatePaymentArgs = {
      data: Prisma.ServicePaymentRequestUncheckedCreateInput;
      include: Prisma.ServicePaymentRequestInclude;
    };
    const createPayment = jest
      .fn<Promise<unknown>, [CreatePaymentArgs]>()
      .mockResolvedValue({
        amount: new Prisma.Decimal(125),
        proofAsset: null,
      });
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      supplierVerification: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'verification-id',
          status: SupplierVerificationStatus.APPROVED,
        }),
      },
      marketplaceSettings: {
        upsert: jest.fn().mockResolvedValue({
          promotionPrice: new Prisma.Decimal(425),
          verificationMonthlyPrice: new Prisma.Decimal(125),
        }),
      },
      servicePaymentRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createPayment,
      },
    } as unknown as PrismaService;
    const service = new ServicePaymentsService(
      prisma,
      {} as CloudinaryService,
      createNotificationsServiceMock(),
    );

    await service.create('owner-id', { verificationId: 'verification-id' });

    const createArgs = createPayment.mock.calls[0][0];
    expect(createArgs.data.supplierId).toBe('supplier-id');
    expect(createArgs.data.paymentType).toBe(ServicePaymentType.VERIFICATION);
    expect(createArgs.data.verificationId).toBe('verification-id');
    expect(createArgs.data.amount).toEqual(new Prisma.Decimal(125));
    expect(createArgs.data.currency).toBe('EGP');
  });

  it('requires proof before a payment can be approved', async () => {
    const updatePayment = jest.fn();
    const transaction = {
      servicePaymentRequest: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'payment-id',
          supplierId: 'supplier-id',
          paymentType: ServicePaymentType.SUBSCRIPTION,
          subscriptionRequestId: 'subscription-request-id',
          promotionId: null,
          proofAssetId: null,
          subscriptionRequest: {},
        }),
        updateMany: updatePayment,
      },
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new ServicePaymentsService(
      prisma,
      {} as CloudinaryService,
      createNotificationsServiceMock(),
    );

    await expect(
      service.decide('payment-id', 'admin-user-id', { approved: true }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(updatePayment).not.toHaveBeenCalled();
  });

  it('activates the captured subscription terms after an approved payment', async () => {
    const subscriptionRequest = {
      id: 'subscription-request-id',
      planId: 'plan-id',
      durationDays: 30,
      planNameAtRequest: 'Starter',
      productLimit: 10,
      supportsBulkImport: false,
    };
    const findPayment = jest.fn().mockResolvedValue({
      id: 'payment-id',
      supplierId: 'supplier-id',
      paymentType: ServicePaymentType.SUBSCRIPTION,
      subscriptionRequestId: subscriptionRequest.id,
      promotionId: null,
      proofAssetId: 'proof-id',
      subscriptionRequest,
    });
    const updatePayment = jest.fn().mockResolvedValue({ count: 1 });
    const updateSubscriptionRequest = jest.fn().mockResolvedValue({ count: 1 });
    type CreateSubscriptionArgs = {
      data: Prisma.SupplierSubscriptionUncheckedCreateInput;
    };
    const createSubscription = jest
      .fn<Promise<unknown>, [CreateSubscriptionArgs]>()
      .mockResolvedValue({});
    const findUniquePayment = jest.fn().mockResolvedValue({
      id: 'payment-id',
      amount: new Prisma.Decimal('250'),
      proofAsset: null,
    });
    const transaction = {
      servicePaymentRequest: {
        findFirst: findPayment,
        updateMany: updatePayment,
        findUniqueOrThrow: findUniquePayment,
      },
      supplierSubscriptionRequest: {
        updateMany: updateSubscriptionRequest,
      },
      supplierSubscription: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createSubscription,
      },
      supplier: {
        findUnique: jest.fn().mockResolvedValue({ ownerUserId: 'owner-id' }),
      },
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new ServicePaymentsService(
      prisma,
      {} as CloudinaryService,
      createNotificationsServiceMock(),
    );

    await service.decide('payment-id', 'admin-user-id', {
      approved: true,
    });

    expect(updatePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'payment-id',
          status: ServicePaymentStatus.PENDING,
          proofAssetId: { not: null },
        },
      }),
    );
    expect(updateSubscriptionRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: subscriptionRequest.id,
          status: 'PENDING',
        },
      }),
    );
    const subscriptionData = createSubscription.mock.calls[0][0].data;
    expect(subscriptionData.supplierId).toBe('supplier-id');
    expect(subscriptionData.planId).toBe('plan-id');
    expect(subscriptionData.requestId).toBe(subscriptionRequest.id);
    expect(subscriptionData.planNameSnapshot).toBe('Starter');
    expect(subscriptionData.productLimit).toBe(10);
    expect(subscriptionData.supportsBulkImport).toBe(false);
    if (!subscriptionData.endsAt) {
      throw new Error('Expected the paid subscription to have an end date');
    }
    expect(
      new Date(subscriptionData.endsAt).getTime() -
        new Date(subscriptionData.startsAt).getTime(),
    ).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it('schedules a paid promotion for seven days after any existing active term', async () => {
    const promotion = {
      id: 'promotion-id',
      productId: 'product-id',
      status: SupplierPromotionStatus.APPROVED,
    };
    const createPayment = {
      id: 'payment-id',
      supplierId: 'supplier-id',
      paymentType: ServicePaymentType.PROMOTION,
      subscriptionRequestId: null,
      promotionId: promotion.id,
      proofAssetId: 'proof-id',
      promotion,
    };
    type UpdatePromotionArgs = {
      where: { id: string; status: SupplierPromotionStatus };
      data: {
        status: SupplierPromotionStatus;
        startsAt: Date;
        endsAt: Date;
      };
    };
    const updatePromotionTyped = jest
      .fn<Promise<{ count: number }>, [UpdatePromotionArgs]>()
      .mockResolvedValue({ count: 1 });
    const transaction = {
      servicePaymentRequest: {
        findFirst: jest.fn().mockResolvedValue(createPayment),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          ...createPayment,
          amount: new Prisma.Decimal(350),
          currency: 'EGP',
          status: ServicePaymentStatus.APPROVED,
          proofAsset: null,
          subscriptionRequest: null,
          promotion: {
            ...promotion,
            startsAt: new Date(),
            endsAt: new Date(),
            product: {
              id: 'product-id',
              nameEn: 'Product',
              nameAr: 'Product',
              slug: 'product',
            },
          },
          supplier: {
            id: 'supplier-id',
            businessName: 'Supplier',
            username: 'supplier',
          },
          reviewedBy: null,
        }),
      },
      supplierPromotion: {
        findFirst: jest.fn().mockResolvedValue({
          endsAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        }),
        updateMany: updatePromotionTyped,
      },
      supplier: {
        findUnique: jest.fn().mockResolvedValue({ ownerUserId: 'owner-id' }),
      },
      $queryRaw: jest.fn(),
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new ServicePaymentsService(
      prisma,
      {} as CloudinaryService,
      createNotificationsServiceMock(),
    );

    await service.decide('payment-id', 'admin-user-id', { approved: true });

    const activation = updatePromotionTyped.mock.calls[0][0];
    expect(activation.where).toEqual({
      id: promotion.id,
      status: SupplierPromotionStatus.APPROVED,
    });
    expect(activation.data.status).toBe(SupplierPromotionStatus.ACTIVE);
    expect(
      activation.data.endsAt.getTime() - activation.data.startsAt.getTime(),
    ).toBe(7 * 24 * 60 * 60 * 1000);
    expect(activation.data.startsAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('activates a verified badge for one calendar month after payment approval', async () => {
    const existingPaidUntil = new Date('2030-01-31T12:00:00.000Z');
    const verification = {
      id: 'verification-id',
      status: SupplierVerificationStatus.APPROVED,
    };
    const payment = {
      id: 'payment-id',
      supplierId: 'supplier-id',
      paymentType: ServicePaymentType.VERIFICATION,
      subscriptionRequestId: null,
      promotionId: null,
      verificationId: verification.id,
      proofAssetId: 'proof-id',
      verification,
    };
    type SupplierUpdateArgs = {
      where: { id: string };
      data: { isVerified: boolean; verifiedUntil: Date };
    };
    const updateSupplier = jest
      .fn<Promise<unknown>, [SupplierUpdateArgs]>()
      .mockResolvedValue({});
    const transaction = {
      servicePaymentRequest: {
        findFirst: jest.fn().mockResolvedValue(payment),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          ...payment,
          amount: new Prisma.Decimal(100),
          currency: 'EGP',
          status: ServicePaymentStatus.APPROVED,
          proofAsset: null,
          subscriptionRequest: null,
          promotion: null,
          verification,
          supplier: {
            id: 'supplier-id',
            businessName: 'Supplier',
            username: 'supplier',
          },
          reviewedBy: null,
        }),
      },
      supplierVerification: {
        findFirst: jest.fn().mockResolvedValue({ id: verification.id }),
      },
      supplier: {
        findUnique: jest.fn().mockResolvedValue({ ownerUserId: 'owner-id' }),
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ verifiedUntil: existingPaidUntil }),
        update: updateSupplier,
      },
      $queryRaw: jest.fn(),
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new ServicePaymentsService(
      prisma,
      {} as CloudinaryService,
      createNotificationsServiceMock(),
    );

    await service.decide('payment-id', 'finance-user-id', { approved: true });

    const update = updateSupplier.mock.calls[0][0];
    expect(update.where.id).toBe('supplier-id');
    expect(update.data.isVerified).toBe(true);
    expect(update.data.verifiedUntil.toISOString()).toBe(
      '2030-02-28T12:00:00.000Z',
    );
  });
});
