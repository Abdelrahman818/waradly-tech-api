import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ServicePaymentStatus,
  SubscriptionRequestStatus,
  SupplierStatus,
  SupplierSubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  CreatePlanDto,
  CreateSubscriptionRequestDto,
  UpdatePlanDto,
} from './dto/plan.dto';

const planSelect = {
  id: true,
  name: true,
  description: true,
  price: true,
  currency: true,
  durationDays: true,
  productLimit: true,
  supportsBulkImport: true,
  isActive: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SupplierPlanSelect;

const requestInclude = {
  plan: { select: planSelect },
} satisfies Prisma.SupplierSubscriptionRequestInclude;

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic() {
    const plans = await this.prisma.supplierPlan.findMany({
      where: { isActive: true },
      select: planSelect,
      orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }, { id: 'asc' }],
    });
    return this.response(
      'Active supplier plans retrieved',
      plans.map((p) => this.planResponse(p)),
    );
  }

  async listAdmin(query: PaginationQueryDto) {
    const [plans, total] = await Promise.all([
      this.prisma.supplierPlan.findMany({
        select: planSelect,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplierPlan.count(),
    ]);
    return this.response(
      'Supplier plans retrieved',
      plans.map((plan) => this.planResponse(plan)),
      this.pageMeta(query, total),
    );
  }

  async getAdmin(planId: string) {
    const plan = await this.prisma.supplierPlan.findUnique({
      where: { id: planId },
      select: planSelect,
    });
    if (!plan) {
      throw new NotFoundException('Supplier plan not found');
    }
    return this.response('Supplier plan retrieved', this.planResponse(plan));
  }

  async createPlan(input: CreatePlanDto) {
    if (input.price > 0 && !input.durationDays) {
      throw new BadRequestException(
        'Paid supplier plans must have a finite duration',
      );
    }
    const plan = await this.prisma.supplierPlan.create({
      data: {
        name: input.name.trim(),
        description: input.description?.trim() || null,
        price: input.price,
        currency: input.currency ?? 'EGP',
        durationDays: input.durationDays ?? null,
        productLimit: input.productLimit ?? null,
        supportsBulkImport: input.supportsBulkImport ?? false,
        isActive: input.isActive ?? false,
        sortOrder: input.sortOrder ?? 0,
      },
      select: planSelect,
    });
    return this.response('Supplier plan created', this.planResponse(plan));
  }

  async updatePlan(planId: string, input: UpdatePlanDto) {
    const existing = await this.prisma.supplierPlan.findUnique({
      where: { id: planId },
      select: { id: true, price: true, durationDays: true },
    });
    if (!existing) {
      throw new NotFoundException('Supplier plan not found');
    }
    const price = input.price ?? existing.price.toNumber();
    const durationDays =
      input.durationDays === undefined
        ? existing.durationDays
        : input.durationDays;
    if (price > 0 && !durationDays) {
      throw new BadRequestException(
        'Paid supplier plans must have a finite duration',
      );
    }

    const plan = await this.prisma.supplierPlan.update({
      where: { id: planId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.price !== undefined ? { price: input.price } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.durationDays !== undefined
          ? { durationDays: input.durationDays ?? null }
          : {}),
        ...(input.productLimit !== undefined
          ? { productLimit: input.productLimit }
          : {}),
        ...(input.supportsBulkImport !== undefined
          ? { supportsBulkImport: input.supportsBulkImport }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
      },
      select: planSelect,
    });
    return this.response('Supplier plan updated', this.planResponse(plan));
  }

  async deletePlan(planId: string) {
    const plan = await this.prisma.supplierPlan.findUnique({
      where: { id: planId },
      select: { id: true },
    });
    if (!plan) {
      throw new NotFoundException('Supplier plan not found');
    }
    const [requestCount, subscriptionCount] = await Promise.all([
      this.prisma.supplierSubscriptionRequest.count({ where: { planId } }),
      this.prisma.supplierSubscription.count({ where: { planId } }),
    ]);

    if (requestCount > 0 || subscriptionCount > 0) {
      const disabled = await this.prisma.supplierPlan.update({
        where: { id: planId },
        data: { isActive: false },
        select: { id: true, isActive: true },
      });
      return this.response(
        'Supplier plan was deactivated because it has request history',
        disabled,
      );
    }

    await this.prisma.supplierPlan.delete({ where: { id: planId } });
    return this.response('Supplier plan deleted', { id: planId });
  }

  async getCurrentSubscription(userId: string) {
    const supplier = await this.requireSupplier(userId);
    const subscription = await this.prisma.supplierSubscription.findFirst({
      where: {
        supplierId: supplier.id,
        status: SupplierSubscriptionStatus.ACTIVE,
        startsAt: { lte: new Date() },
        OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
      },
      include: {
        plan: { select: { id: true, name: true } },
      },
      orderBy: { endsAt: 'desc' },
    });
    return this.response(
      'Current supplier subscription retrieved',
      subscription ? this.subscriptionResponse(subscription) : null,
    );
  }

  async createSubscriptionRequest(
    userId: string,
    input: CreateSubscriptionRequestDto,
  ) {
    const supplier = await this.requireSupplier(userId);
    const plan = await this.prisma.supplierPlan.findFirst({
      where: { id: input.planId, isActive: true },
      select: {
        id: true,
        name: true,
        price: true,
        currency: true,
        durationDays: true,
        productLimit: true,
        supportsBulkImport: true,
      },
    });
    if (!plan) {
      throw new NotFoundException('Active supplier plan not found');
    }
    if (plan.price.toNumber() === 0 && plan.durationDays === null) {
      throw new ConflictException(
        'The Free plan is activated automatically after supplier approval',
      );
    }
    const pending = await this.prisma.supplierSubscriptionRequest.findFirst({
      where: {
        supplierId: supplier.id,
        status: SubscriptionRequestStatus.PENDING,
      },
      select: { id: true },
    });
    if (pending) {
      throw new ConflictException(
        'A subscription request is already awaiting review',
      );
    }

    const request = await this.prisma.supplierSubscriptionRequest.create({
      data: {
        supplierId: supplier.id,
        planId: plan.id,
        planNameAtRequest: plan.name,
        priceAtRequest: plan.price,
        currency: plan.currency,
        durationDays: plan.durationDays,
        productLimit: plan.productLimit,
        supportsBulkImport: plan.supportsBulkImport,
      },
      include: requestInclude,
    });
    return this.response(
      'Subscription request submitted for manual payment review',
      this.requestResponse(request),
    );
  }

  async listSubscriptionRequests(userId: string, query: PaginationQueryDto) {
    const supplier = await this.requireSupplier(userId);
    const where = { supplierId: supplier.id };
    const [requests, total] = await Promise.all([
      this.prisma.supplierSubscriptionRequest.findMany({
        where,
        include: requestInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplierSubscriptionRequest.count({ where }),
    ]);
    return this.response(
      'Subscription requests retrieved',
      requests.map((request) => this.requestResponse(request)),
      this.pageMeta(query, total),
    );
  }

  async getSubscriptionRequest(userId: string, requestId: string) {
    const supplier = await this.requireSupplier(userId);
    const request = await this.prisma.supplierSubscriptionRequest.findFirst({
      where: { id: requestId, supplierId: supplier.id },
      include: requestInclude,
    });
    if (!request) {
      throw new NotFoundException('Subscription request not found');
    }
    return this.response(
      'Subscription request retrieved',
      this.requestResponse(request),
    );
  }

  async cancelSubscriptionRequest(userId: string, requestId: string) {
    const supplier = await this.requireSupplier(userId);
    const pendingPayment = await this.prisma.servicePaymentRequest.findFirst({
      where: {
        subscriptionRequestId: requestId,
        supplierId: supplier.id,
        status: ServicePaymentStatus.PENDING,
      },
      select: { id: true },
    });
    if (pendingPayment) {
      throw new ConflictException(
        'A subscription request with pending payment review cannot be cancelled',
      );
    }

    const result = await this.prisma.supplierSubscriptionRequest.updateMany({
      where: {
        id: requestId,
        supplierId: supplier.id,
        status: SubscriptionRequestStatus.PENDING,
      },
      data: {
        status: SubscriptionRequestStatus.CANCELLED,
        reviewedAt: new Date(),
      },
    });
    if (result.count === 0) {
      throw new NotFoundException('Pending subscription request not found');
    }
    return this.response('Subscription request cancelled', {
      id: requestId,
      status: SubscriptionRequestStatus.CANCELLED,
    });
  }

  async listAdminSubscriptions(query: PaginationQueryDto) {
    const [subscriptions, total] = await Promise.all([
      this.prisma.supplierSubscription.findMany({
        include: {
          plan: { select: { id: true, name: true } },
          supplier: {
            select: { id: true, businessName: true, username: true },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplierSubscription.count(),
    ]);
    return this.response(
      'Supplier subscriptions retrieved',
      subscriptions.map((subscription) =>
        this.subscriptionResponse(subscription),
      ),
      this.pageMeta(query, total),
    );
  }

  async getAdminSubscription(subscriptionId: string) {
    const subscription = await this.prisma.supplierSubscription.findUnique({
      where: { id: subscriptionId },
      include: {
        plan: { select: { id: true, name: true } },
        supplier: {
          select: { id: true, businessName: true, username: true },
        },
      },
    });
    if (!subscription) {
      throw new NotFoundException('Supplier subscription not found');
    }
    return this.response(
      'Supplier subscription retrieved',
      this.subscriptionResponse(subscription),
    );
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

  private planResponse<T extends { price: Prisma.Decimal }>(plan: T) {
    return { ...plan, price: plan.price.toNumber() };
  }

  private requestResponse<
    T extends {
      priceAtRequest: Prisma.Decimal;
      plan: { price: Prisma.Decimal };
    },
  >(request: T) {
    return {
      ...request,
      priceAtRequest: request.priceAtRequest.toNumber(),
      plan: this.planResponse(request.plan),
    };
  }

  private subscriptionResponse<
    T extends {
      plan: { id: string; name: string };
    },
  >(subscription: T) {
    return subscription;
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
