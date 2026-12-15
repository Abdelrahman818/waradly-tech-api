import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  NotificationCategory,
  ServicePaymentStatus,
  ServicePaymentType,
  SubscriptionRequestStatus,
  SupplierPromotionStatus,
  SupplierStatus,
  SupplierSubscriptionStatus,
  SupplierVerificationStatus,
} from '@prisma/client';
import { MediaPurpose } from '../media/dto/create-upload-signature.dto';
import { CloudinaryService } from '../media/cloudinary.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  AttachPaymentProofDto,
  CreateServicePaymentRequestDto,
  DecideServicePaymentRequestDto,
} from './dto/service-payment.dto';

const paymentInclude = {
  supplier: {
    select: { id: true, businessName: true, username: true },
  },
  subscriptionRequest: {
    select: {
      id: true,
      status: true,
      planNameAtRequest: true,
      priceAtRequest: true,
      currency: true,
      durationDays: true,
      productLimit: true,
      supportsBulkImport: true,
    },
  },
  promotion: {
    select: {
      id: true,
      productId: true,
      status: true,
      startsAt: true,
      endsAt: true,
      product: { select: { id: true, nameEn: true, nameAr: true, slug: true } },
    },
  },
  verification: {
    select: {
      id: true,
      status: true,
      supplier: {
        select: { id: true, isVerified: true, verifiedUntil: true },
      },
    },
  },
  proofAsset: {
    select: {
      id: true,
      publicId: true,
      purpose: true,
      resourceType: true,
      deliveryType: true,
      format: true,
      bytes: true,
      createdAt: true,
    },
  },
  reviewedBy: {
    select: { id: true, fullName: true },
  },
} satisfies Prisma.ServicePaymentRequestInclude;

type PaymentWithRelations = Prisma.ServicePaymentRequestGetPayload<{
  include: typeof paymentInclude;
}>;

function addCalendarMonth(date: Date) {
  const result = new Date(date);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + 1);
  const finalDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, finalDay));
  return result;
}

@Injectable()
export class ServicePaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(userId: string, input: CreateServicePaymentRequestDto) {
    const supplier = await this.requireSupplier(userId);
    const targetCount = [
      input.subscriptionRequestId,
      input.promotionId,
      input.verificationId,
    ].filter(Boolean).length;
    if (targetCount !== 1) {
      throw new BadRequestException('Provide exactly one service request ID');
    }

    if (input.subscriptionRequestId) {
      const subscriptionRequest =
        await this.prisma.supplierSubscriptionRequest.findFirst({
          where: {
            id: input.subscriptionRequestId,
            supplierId: supplier.id,
            status: SubscriptionRequestStatus.PENDING,
          },
          select: {
            id: true,
            priceAtRequest: true,
            currency: true,
          },
        });
      if (!subscriptionRequest) {
        throw new NotFoundException('Pending subscription request not found');
      }

      const existing = await this.prisma.servicePaymentRequest.findFirst({
        where: {
          subscriptionRequestId: subscriptionRequest.id,
          status: ServicePaymentStatus.PENDING,
        },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException(
          'A payment request is already pending for this subscription',
        );
      }

      let payment: PaymentWithRelations;
      try {
        payment = await this.prisma.servicePaymentRequest.create({
          data: {
            supplierId: supplier.id,
            paymentType: ServicePaymentType.SUBSCRIPTION,
            subscriptionRequestId: subscriptionRequest.id,
            amount: subscriptionRequest.priceAtRequest,
            currency: subscriptionRequest.currency,
          },
          include: paymentInclude,
        });
      } catch (error) {
        this.throwForDuplicatePendingPayment(error);
        throw error;
      }
      return this.response(
        'Service payment request created',
        this.serialize(payment),
      );
    }

    if (input.promotionId) {
      const promotion = await this.prisma.supplierPromotion.findFirst({
        where: {
          id: input.promotionId,
          supplierId: supplier.id,
          status: SupplierPromotionStatus.APPROVED,
        },
        select: { id: true },
      });
      if (!promotion) {
        throw new NotFoundException('Marketing-approved promotion not found');
      }

      const existing = await this.prisma.servicePaymentRequest.findFirst({
        where: {
          promotionId: promotion.id,
          status: ServicePaymentStatus.PENDING,
        },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException(
          'A payment request is already pending for this promotion',
        );
      }

      const settings = await this.getMarketplaceSettings();
      let payment: PaymentWithRelations;
      try {
        payment = await this.prisma.servicePaymentRequest.create({
          data: {
            supplierId: supplier.id,
            paymentType: ServicePaymentType.PROMOTION,
            promotionId: promotion.id,
            amount: settings.promotionPrice,
            currency: 'EGP',
          },
          include: paymentInclude,
        });
      } catch (error) {
        this.throwForDuplicatePendingPayment(error);
        throw error;
      }
      return this.response(
        'Service payment request created',
        this.serialize(payment),
      );
    }

    const verificationId = input.verificationId;
    if (!verificationId) {
      throw new BadRequestException('Provide exactly one service request ID');
    }

    const verification = await this.prisma.supplierVerification.findFirst({
      where: {
        id: verificationId,
        supplierId: supplier.id,
        status: SupplierVerificationStatus.APPROVED,
      },
      select: { id: true },
    });
    if (!verification) {
      throw new NotFoundException(
        'Identity-approved supplier verification not found',
      );
    }

    const existing = await this.prisma.servicePaymentRequest.findFirst({
      where: {
        verificationId: verification.id,
        status: ServicePaymentStatus.PENDING,
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'A payment request is already pending for this verification',
      );
    }

    const settings = await this.getMarketplaceSettings();
    let payment: PaymentWithRelations;
    try {
      payment = await this.prisma.servicePaymentRequest.create({
        data: {
          supplierId: supplier.id,
          paymentType: ServicePaymentType.VERIFICATION,
          verificationId: verification.id,
          amount: settings.verificationMonthlyPrice,
          currency: 'EGP',
        },
        include: paymentInclude,
      });
    } catch (error) {
      this.throwForDuplicatePendingPayment(error);
      throw error;
    }
    return this.response(
      'Service payment request created',
      this.serialize(payment),
    );
  }

  async attachProof(
    userId: string,
    requestId: string,
    input: AttachPaymentProofDto,
  ) {
    const supplier = await this.requireSupplier(userId);
    const payment = await this.prisma.servicePaymentRequest.findFirst({
      where: {
        id: requestId,
        supplierId: supplier.id,
        status: ServicePaymentStatus.PENDING,
      },
      select: { id: true },
    });
    if (!payment) {
      throw new NotFoundException('Pending payment request not found');
    }

    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        id: input.assetId,
        ownerUserId: userId,
        purpose: MediaPurpose.PAYMENT_PROOF,
        secureUrl: null,
        deliveryType: 'authenticated',
      },
      select: { id: true },
    });
    if (!asset) {
      throw new BadRequestException(
        'Payment proof must be a registered private upload owned by this user',
      );
    }

    try {
      const updated = await this.prisma.servicePaymentRequest.update({
        where: { id: payment.id },
        data: { proofAssetId: asset.id },
        include: paymentInclude,
      });
      return this.response('Payment proof attached', this.serialize(updated));
    } catch (error) {
      this.throwForDuplicateProof(error);
      throw error;
    }
  }

  async listSupplier(userId: string, query: PaginationQueryDto) {
    const supplier = await this.requireSupplier(userId);
    const where = { supplierId: supplier.id };
    const [payments, total] = await Promise.all([
      this.prisma.servicePaymentRequest.findMany({
        where,
        include: paymentInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.servicePaymentRequest.count({ where }),
    ]);
    return this.response(
      'Service payment requests retrieved',
      payments.map((payment) => this.serialize(payment)),
      this.pageMeta(query, total),
    );
  }

  async listAdmin(query: PaginationQueryDto) {
    const [payments, total] = await Promise.all([
      this.prisma.servicePaymentRequest.findMany({
        include: paymentInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.servicePaymentRequest.count(),
    ]);
    return this.response(
      'Service payment requests retrieved',
      payments.map((payment) => this.serialize(payment)),
      this.pageMeta(query, total),
    );
  }

  async getAdmin(requestId: string) {
    const payment = await this.prisma.servicePaymentRequest.findUnique({
      where: { id: requestId },
      include: paymentInclude,
    });
    if (!payment) {
      throw new NotFoundException('Service payment request not found');
    }
    return this.response('Service payment request retrieved', {
      ...this.serialize(payment),
      proofAccessUrl: payment.proofAsset
        ? this.cloudinary.createPrivateDownloadUrl(payment.proofAsset)
        : null,
    });
  }

  async decide(
    requestId: string,
    reviewerUserId: string,
    input: DecideServicePaymentRequestDto,
  ) {
    if (!input.approved && !input.reason?.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }
    const reviewedAt = new Date();
    const reviewReason = input.reason?.trim() || null;

    return this.prisma.$transaction(async (transaction) => {
      const payment = await transaction.servicePaymentRequest.findFirst({
        where: {
          id: requestId,
          status: ServicePaymentStatus.PENDING,
        },
        include: {
          subscriptionRequest: true,
          promotion: {
            select: {
              id: true,
              productId: true,
              status: true,
            },
          },
          verification: {
            select: {
              id: true,
              status: true,
              supplierId: true,
            },
          },
        },
      });
      if (!payment) {
        throw new NotFoundException('Pending payment request not found');
      }

      if (input.approved && !payment.proofAssetId) {
        throw new BadRequestException(
          'Payment proof is required before approval',
        );
      }

      const changed = await transaction.servicePaymentRequest.updateMany({
        where: {
          id: payment.id,
          status: ServicePaymentStatus.PENDING,
          ...(input.approved ? { proofAssetId: { not: null } } : {}),
        },
        data: {
          status: input.approved
            ? ServicePaymentStatus.APPROVED
            : ServicePaymentStatus.REJECTED,
          reviewedByUserId: reviewerUserId,
          reviewedAt,
          reviewReason,
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException(
          'The payment request has already been reviewed',
        );
      }

      if (input.approved) {
        if (payment.paymentType === ServicePaymentType.SUBSCRIPTION) {
          const subscriptionRequestId = payment.subscriptionRequestId;
          if (!payment.subscriptionRequest || !subscriptionRequestId) {
            throw new ConflictException(
              'Subscription payment is missing its subscription request',
            );
          }
          const requestUpdated =
            await transaction.supplierSubscriptionRequest.updateMany({
              where: {
                id: subscriptionRequestId,
                status: SubscriptionRequestStatus.PENDING,
              },
              data: {
                status: SubscriptionRequestStatus.APPROVED,
                reviewedAt,
                reviewReason,
              },
            });
          if (requestUpdated.count !== 1) {
            throw new ConflictException(
              'The subscription request is no longer pending',
            );
          }

          const now = new Date();
          const latestSubscription =
            await transaction.supplierSubscription.findFirst({
              where: {
                supplierId: payment.supplierId,
                status: SupplierSubscriptionStatus.ACTIVE,
                OR: [{ endsAt: null }, { endsAt: { gt: now } }],
              },
              orderBy: [{ startsAt: 'desc' }, { createdAt: 'desc' }],
              select: { id: true, endsAt: true },
            });
          const startsAt =
            latestSubscription?.endsAt && latestSubscription.endsAt > now
              ? latestSubscription.endsAt
              : now;
          if (latestSubscription && latestSubscription.endsAt === null) {
            await transaction.supplierSubscription.update({
              where: { id: latestSubscription.id },
              data: { status: SupplierSubscriptionStatus.CANCELLED },
            });
          }
          const durationDays = payment.subscriptionRequest.durationDays;
          if (durationDays === null) {
            throw new ConflictException(
              'Non-expiring Free subscriptions are activated automatically after supplier approval',
            );
          }
          const endsAt = new Date(
            startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000,
          );

          await transaction.supplierSubscription.create({
            data: {
              supplierId: payment.supplierId,
              planId: payment.subscriptionRequest.planId,
              requestId: subscriptionRequestId,
              startsAt,
              endsAt,
              planNameSnapshot: payment.subscriptionRequest.planNameAtRequest,
              productLimit: payment.subscriptionRequest.productLimit,
              supportsBulkImport:
                payment.subscriptionRequest.supportsBulkImport,
            },
          });
        } else if (payment.paymentType === ServicePaymentType.PROMOTION) {
          const promotion = payment.promotion;
          if (
            !promotion ||
            promotion.status !== SupplierPromotionStatus.APPROVED
          ) {
            throw new ConflictException(
              'Promotion must be approved before its payment can be approved',
            );
          }

          await transaction.$queryRaw`
            SELECT id FROM products WHERE id = ${promotion.productId}::uuid FOR UPDATE
          `;
          const now = new Date();
          const latestPromotion = await transaction.supplierPromotion.findFirst(
            {
              where: {
                productId: promotion.productId,
                status: SupplierPromotionStatus.ACTIVE,
                endsAt: { gt: now },
              },
              orderBy: { endsAt: 'desc' },
              select: { endsAt: true },
            },
          );
          const startsAt =
            latestPromotion &&
            latestPromotion.endsAt &&
            latestPromotion.endsAt > now
              ? latestPromotion.endsAt
              : now;
          const endsAt = new Date(startsAt.getTime() + 7 * 24 * 60 * 60 * 1000);
          const activated = await transaction.supplierPromotion.updateMany({
            where: {
              id: promotion.id,
              status: SupplierPromotionStatus.APPROVED,
            },
            data: {
              status: SupplierPromotionStatus.ACTIVE,
              startsAt,
              endsAt,
            },
          });
          if (activated.count !== 1) {
            throw new ConflictException(
              'Promotion is no longer approved for activation',
            );
          }
        } else {
          if (
            !payment.verificationId ||
            payment.verification?.status !== SupplierVerificationStatus.APPROVED
          ) {
            throw new ConflictException(
              'Identity approval is required before verification payment',
            );
          }

          await transaction.$queryRaw`
            SELECT id FROM suppliers WHERE id = ${payment.supplierId}::uuid FOR UPDATE
          `;
          const verification = await transaction.supplierVerification.findFirst(
            {
              where: {
                id: payment.verificationId,
                supplierId: payment.supplierId,
                status: SupplierVerificationStatus.APPROVED,
              },
              select: { id: true },
            },
          );
          if (!verification) {
            throw new ConflictException(
              'Identity approval was revoked before payment approval',
            );
          }

          const supplier = await transaction.supplier.findUniqueOrThrow({
            where: { id: payment.supplierId },
            select: { verifiedUntil: true },
          });
          const now = new Date();
          const startsAt =
            supplier.verifiedUntil && supplier.verifiedUntil > now
              ? supplier.verifiedUntil
              : now;
          const endsAt = addCalendarMonth(startsAt);
          await transaction.supplier.update({
            where: { id: payment.supplierId },
            data: { isVerified: true, verifiedUntil: endsAt },
          });
        }
      }

      const supplierOwner = await transaction.supplier.findUnique({
        where: { id: payment.supplierId },
        select: { ownerUserId: true },
      });
      if (!supplierOwner) {
        throw new NotFoundException('Supplier not found');
      }
      await this.notifications.createInTransaction(transaction, {
        recipientUserId: supplierOwner.ownerUserId,
        category: NotificationCategory.PAYMENT,
        title: input.approved ? 'Payment approved' : 'Payment rejected',
        body: `Your ${payment.paymentType.toLowerCase()} service payment request was ${input.approved ? 'approved' : 'rejected'}.`,
      });

      const updated = await transaction.servicePaymentRequest.findUniqueOrThrow(
        {
          where: { id: payment.id },
          include: paymentInclude,
        },
      );
      return this.response(
        input.approved
          ? payment.paymentType === ServicePaymentType.SUBSCRIPTION
            ? 'Payment approved and subscription activated'
            : payment.paymentType === ServicePaymentType.PROMOTION
              ? 'Payment approved and promotion scheduled'
              : 'Payment approved and verification active for one month'
          : 'Payment request rejected',
        this.serialize(updated),
      );
    });
  }

  private async requireSupplier(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId, status: SupplierStatus.APPROVED },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Approved supplier profile not found');
    }
    return supplier;
  }

  private getMarketplaceSettings() {
    return this.prisma.marketplaceSettings.upsert({
      where: { id: 'global' },
      create: { id: 'global' },
      update: {},
      select: {
        promotionPrice: true,
        verificationMonthlyPrice: true,
      },
    });
  }

  private serialize(payment: PaymentWithRelations) {
    const { proofAsset, amount, ...data } = payment;
    return {
      ...data,
      amount: amount.toNumber(),
      proofAsset: proofAsset
        ? {
            id: proofAsset.id,
            purpose: proofAsset.purpose,
            resourceType: proofAsset.resourceType,
            format: proofAsset.format,
            bytes: proofAsset.bytes,
            createdAt: proofAsset.createdAt,
          }
        : null,
    };
  }

  private throwForDuplicateProof(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'This payment proof is already attached to another request',
      );
    }
  }

  private throwForDuplicatePendingPayment(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'A payment request is already pending for this service',
      );
    }
  }

  private pageMeta(query: PaginationQueryDto, total: number) {
    return {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  private response<T>(message: string, data: T, meta: unknown = null) {
    return { success: true, message, data, meta };
  }
}
