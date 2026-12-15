import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  Prisma,
  SubscriptionRequestStatus,
  SupplierStatus,
  SupplierSubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminManagementQueryDto,
  UpdateAdminSupplierStatusDto,
  UpdateAdminUserStatusDto,
} from './dto/admin-management.dto';

const adminSupplierSelect = {
  id: true,
  businessName: true,
  username: true,
  description: true,
  logoUrl: true,
  governorate: true,
  city: true,
  status: true,
  isVerified: true,
  verifiedUntil: true,
  createdAt: true,
  updatedAt: true,
  owner: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      status: true,
    },
  },
  _count: { select: { products: true, orders: true } },
} satisfies Prisma.SupplierSelect;

const adminUserSelect = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  preferredLanguage: true,
  status: true,
  deletedAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const adminUserDetailSelect = {
  ...adminUserSelect,
  customerProfile: {
    select: {
      governorate: true,
      city: true,
      streetAddress: true,
      deliveryNotes: true,
    },
  },
  supplierProfiles: {
    select: {
      id: true,
      businessName: true,
      username: true,
      status: true,
      isVerified: true,
      verifiedUntil: true,
    },
    orderBy: { createdAt: 'desc' },
  },
  _count: { select: { orders: true } },
} satisfies Prisma.UserSelect;

const adminCustomerSelect = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  status: true,
  createdAt: true,
  customerProfile: {
    select: {
      governorate: true,
      city: true,
      streetAddress: true,
      deliveryNotes: true,
    },
  },
  _count: { select: { orders: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class AdminManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async listSuppliers(query: AdminManagementQueryDto) {
    const where: Prisma.SupplierWhereInput = {
      ...(query.supplierStatus ? { status: query.supplierStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { businessName: { contains: query.search, mode: 'insensitive' } },
              { username: { contains: query.search, mode: 'insensitive' } },
              {
                owner: {
                  is: {
                    OR: [
                      {
                        fullName: {
                          contains: query.search,
                          mode: 'insensitive',
                        },
                      },
                      {
                        email: {
                          contains: query.search,
                          mode: 'insensitive',
                        },
                      },
                      {
                        phone: {
                          contains: query.search,
                          mode: 'insensitive',
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        select: adminSupplierSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplier.count({ where }),
    ]);
    return this.paginated('Admin suppliers retrieved', items, query, total);
  }

  async getSupplier(supplierId: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id: supplierId },
      select: adminSupplierSelect,
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }
    return this.response('Admin supplier retrieved', supplier);
  }

  async updateSupplierStatus(
    supplierId: string,
    input: UpdateAdminSupplierStatusDto,
  ) {
    const current = await this.prisma.supplier.findUnique({
      where: { id: supplierId },
      select: {
        id: true,
        owner: { select: { status: true, deletedAt: true } },
      },
    });
    if (!current) {
      throw new NotFoundException('Supplier not found');
    }
    if (
      input.status === SupplierStatus.APPROVED &&
      (current.owner.status !== AccountStatus.ACTIVE || current.owner.deletedAt)
    ) {
      throw new ConflictException(
        'A supplier with a closed or suspended owner cannot be approved',
      );
    }
    const supplier =
      input.status === SupplierStatus.APPROVED
        ? await this.prisma.$transaction(async (transaction) => {
            const approvedSupplier = await transaction.supplier.update({
              where: { id: supplierId },
              data: { status: input.status },
              select: adminSupplierSelect,
            });
            const freePlan = await transaction.supplierPlan.findFirst({
              where: {
                name: 'Free',
                price: 0,
                durationDays: null,
                isActive: true,
              },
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
            if (!freePlan) {
              throw new ConflictException(
                'The active Free supplier plan is not configured',
              );
            }

            const now = new Date();
            const activeSubscription =
              await transaction.supplierSubscription.findFirst({
                where: {
                  supplierId,
                  status: SupplierSubscriptionStatus.ACTIVE,
                  startsAt: { lte: now },
                  OR: [{ endsAt: null }, { endsAt: { gt: now } }],
                },
                select: { id: true },
              });
            if (!activeSubscription) {
              const request =
                await transaction.supplierSubscriptionRequest.create({
                  data: {
                    supplierId,
                    planId: freePlan.id,
                    planNameAtRequest: freePlan.name,
                    priceAtRequest: freePlan.price,
                    currency: freePlan.currency,
                    durationDays: freePlan.durationDays,
                    productLimit: freePlan.productLimit,
                    supportsBulkImport: freePlan.supportsBulkImport,
                    status: SubscriptionRequestStatus.APPROVED,
                    reviewedAt: now,
                    reviewReason:
                      'Automatically activated after supplier approval',
                  },
                  select: { id: true },
                });
              await transaction.supplierSubscription.create({
                data: {
                  supplierId,
                  planId: freePlan.id,
                  requestId: request.id,
                  startsAt: now,
                  endsAt: null,
                  planNameSnapshot: freePlan.name,
                  productLimit: freePlan.productLimit,
                  supportsBulkImport: freePlan.supportsBulkImport,
                },
              });
            }
            return approvedSupplier;
          })
        : await this.prisma.supplier.update({
            where: { id: supplierId },
            data: { status: input.status },
            select: adminSupplierSelect,
          });
    return this.response('Supplier status updated', supplier);
  }

  async listUsers(query: AdminManagementQueryDto) {
    const where: Prisma.UserWhereInput = {
      ...(query.userStatus ? { status: query.userStatus } : {}),
      ...(query.search
        ? {
            OR: [
              {
                fullName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: adminUserSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return this.paginated('Admin users retrieved', items, query, total);
  }

  async getUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: adminUserDetailSelect,
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.response('Admin user retrieved', user);
  }

  async updateUserStatus(userId: string, input: UpdateAdminUserStatusDto) {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true, isSuperAdmin: true },
    });
    if (!current) {
      throw new NotFoundException('User not found');
    }
    if (current.isSuperAdmin) {
      throw new ConflictException(
        'Super Admin status cannot be changed through user management',
      );
    }
    if (
      current.status === AccountStatus.CLOSED &&
      input.status !== AccountStatus.CLOSED
    ) {
      throw new ConflictException('Closed accounts cannot be reactivated');
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { status: input.status },
      select: adminUserSelect,
    });
    return this.response('User status updated', user);
  }

  async listCustomers(query: AdminManagementQueryDto) {
    const where: Prisma.UserWhereInput = {
      customerProfile: { isNot: null },
      ...(query.userStatus ? { status: query.userStatus } : {}),
      ...(query.search
        ? {
            OR: [
              {
                fullName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: adminCustomerSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return this.paginated('Admin customers retrieved', items, query, total);
  }

  async getCustomer(userId: string) {
    const customer = await this.prisma.user.findFirst({
      where: { id: userId, customerProfile: { isNot: null } },
      select: adminCustomerSelect,
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return this.response('Admin customer retrieved', customer);
  }

  private paginated<T>(
    message: string,
    data: T[],
    query: AdminManagementQueryDto,
    total: number,
  ) {
    return {
      success: true,
      message,
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }
}
