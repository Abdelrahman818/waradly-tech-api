import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ProductStatus,
  SupplierPromotionStatus,
  SupplierStatus,
} from '@prisma/client';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminSupplierPromotionQueryDto,
  CreateSupplierPromotionDto,
  DecideSupplierPromotionDto,
} from './dto/supplier-promotion.dto';

const supplierPromotionInclude = {
  product: {
    select: { id: true, nameEn: true, nameAr: true, slug: true, status: true },
  },
  paymentRequests: {
    select: {
      id: true,
      status: true,
      amount: true,
      currency: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  },
} satisfies Prisma.SupplierPromotionInclude;

const adminPromotionInclude = {
  supplier: {
    select: { id: true, businessName: true, username: true },
  },
  product: {
    select: { id: true, nameEn: true, nameAr: true, slug: true, status: true },
  },
  paymentRequests: {
    select: {
      id: true,
      status: true,
      amount: true,
      currency: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  },
  reviewedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.SupplierPromotionInclude;

@Injectable()
export class PromotionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, input: CreateSupplierPromotionDto) {
    const supplier = await this.requireSupplier(userId);
    await this.requirePublishedProduct(input.productId, supplier.id);
    return this.createPending(supplier.id, input.productId, null);
  }

  async renew(userId: string, promotionId: string) {
    const supplier = await this.requireSupplier(userId);
    const previous = await this.prisma.supplierPromotion.findFirst({
      where: {
        id: promotionId,
        supplierId: supplier.id,
        status: SupplierPromotionStatus.ACTIVE,
      },
      select: { productId: true },
    });
    if (!previous) {
      throw new NotFoundException('Active promotion not found');
    }
    await this.requirePublishedProduct(previous.productId, supplier.id);
    return this.createPending(supplier.id, previous.productId, promotionId);
  }

  async listSupplier(userId: string, query: PaginationQueryDto) {
    const supplier = await this.requireSupplier(userId);
    const where = { supplierId: supplier.id };
    const [promotions, total] = await Promise.all([
      this.prisma.supplierPromotion.findMany({
        where,
        include: supplierPromotionInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplierPromotion.count({ where }),
    ]);
    return this.response(
      'Supplier promotions retrieved',
      promotions.map((promotion) => this.serialize(promotion)),
      this.pageMeta(query, total),
    );
  }

  async getSupplier(userId: string, promotionId: string) {
    const supplier = await this.requireSupplier(userId);
    const promotion = await this.prisma.supplierPromotion.findFirst({
      where: { id: promotionId, supplierId: supplier.id },
      include: supplierPromotionInclude,
    });
    if (!promotion) {
      throw new NotFoundException('Supplier promotion not found');
    }
    return this.response(
      'Supplier promotion retrieved',
      this.serialize(promotion),
    );
  }

  async cancelPending(userId: string, promotionId: string) {
    const supplier = await this.requireSupplier(userId);
    const promotion = await this.prisma.supplierPromotion.findFirst({
      where: { id: promotionId, supplierId: supplier.id },
      select: { id: true, status: true },
    });
    if (!promotion) {
      throw new NotFoundException('Supplier promotion not found');
    }
    if (promotion.status !== SupplierPromotionStatus.PENDING) {
      throw new ConflictException('Only a pending promotion can be cancelled');
    }
    const updated = await this.prisma.supplierPromotion.updateMany({
      where: {
        id: promotion.id,
        status: SupplierPromotionStatus.PENDING,
      },
      data: { status: SupplierPromotionStatus.CANCELLED },
    });
    if (updated.count !== 1) {
      throw new ConflictException('Supplier promotion is no longer pending');
    }
    return this.response('Pending promotion cancelled', {
      id: promotion.id,
      status: SupplierPromotionStatus.CANCELLED,
    });
  }

  async listAdmin(query: AdminSupplierPromotionQueryDto) {
    const where: Prisma.SupplierPromotionWhereInput = query.status
      ? { status: query.status }
      : {};
    const [promotions, total] = await Promise.all([
      this.prisma.supplierPromotion.findMany({
        where,
        include: adminPromotionInclude,
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplierPromotion.count({ where }),
    ]);
    return this.response(
      'Supplier promotions retrieved',
      promotions.map((promotion) => this.serialize(promotion)),
      this.pageMeta(query, total),
    );
  }

  async getAdmin(promotionId: string) {
    const promotion = await this.prisma.supplierPromotion.findUnique({
      where: { id: promotionId },
      include: adminPromotionInclude,
    });
    if (!promotion) {
      throw new NotFoundException('Supplier promotion not found');
    }
    return this.response(
      'Supplier promotion retrieved',
      this.serialize(promotion),
    );
  }

  async decide(
    promotionId: string,
    reviewerUserId: string,
    input: DecideSupplierPromotionDto,
  ) {
    const reason = input.reason?.trim();
    if (!input.approved && !reason) {
      throw new BadRequestException('A rejection reason is required');
    }
    const updated = await this.prisma.supplierPromotion.updateMany({
      where: {
        id: promotionId,
        status: SupplierPromotionStatus.PENDING,
      },
      data: {
        status: input.approved
          ? SupplierPromotionStatus.APPROVED
          : SupplierPromotionStatus.REJECTED,
        reviewedByUserId: reviewerUserId,
        reviewedAt: new Date(),
        reviewReason: reason || null,
      },
    });
    if (updated.count !== 1) {
      const exists = await this.prisma.supplierPromotion.findUnique({
        where: { id: promotionId },
        select: { id: true },
      });
      if (!exists) {
        throw new NotFoundException('Supplier promotion not found');
      }
      throw new ConflictException('Supplier promotion is no longer pending');
    }
    return this.getAdmin(promotionId);
  }

  private async createPending(
    supplierId: string,
    productId: string,
    renewalOfId: string | null,
  ) {
    const existing = await this.prisma.supplierPromotion.findFirst({
      where: {
        productId,
        status: {
          in: [
            SupplierPromotionStatus.PENDING,
            SupplierPromotionStatus.APPROVED,
          ],
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'A promotion request is already awaiting review or payment for this product',
      );
    }

    try {
      const promotion = await this.prisma.supplierPromotion.create({
        data: {
          supplierId,
          productId,
          renewalOfId,
        },
        include: supplierPromotionInclude,
      });
      return this.response(
        renewalOfId ? 'Promotion renewal requested' : 'Promotion requested',
        this.serialize(promotion),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A promotion request is already awaiting review or payment for this product',
        );
      }
      throw error;
    }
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

  private async requirePublishedProduct(productId: string, supplierId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        supplierId,
        status: ProductStatus.PUBLISHED,
      },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Published supplier product not found');
    }
  }

  private serialize<
    T extends { paymentRequests: Array<{ amount: Prisma.Decimal }> },
  >(promotion: T) {
    return {
      ...promotion,
      paymentRequests: promotion.paymentRequests.map((payment) => ({
        ...payment,
        amount: payment.amount.toNumber(),
      })),
    };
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
