import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AccountStatus,
  NotificationCategory,
  OrderStatus,
  Prisma,
  SupplierStatus,
} from '@prisma/client';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { CheckoutsService } from '../checkouts/checkouts.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SupplierOrderStatusDto } from './dto/order.dto';
import {
  AdminOrdersQueryDto,
  ReviewAdminOrderDto,
} from './dto/admin-order.dto';

const orderDetailInclude = {
  items: { orderBy: { createdAt: 'asc' } },
  statusHistory: { orderBy: { createdAt: 'asc' } },
  supplier: {
    select: { id: true, businessName: true, username: true, ownerUserId: true },
  },
  receipt: {
    select: { generationState: true, generatedAt: true, secureUrl: true },
  },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checkoutsService: CheckoutsService,
    private readonly notifications: NotificationsService,
  ) {}

  async listCustomerOrders(userId: string, query: PaginationQueryDto) {
    const where: Prisma.OrderWhereInput = { customerId: userId };
    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderDetailInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);

    return this.paginatedResponse(orders, query, total);
  }

  async customerAnalytics(userId: string) {
    const groups = await this.prisma.order.groupBy({
      by: ['status', 'currency'],
      where: { customerId: userId },
      _count: { _all: true },
      _sum: { total: true },
      orderBy: [{ status: 'asc' }, { currency: 'asc' }],
    });
    const countsByStatus = new Map<OrderStatus, number>();
    const deliveredSpendByCurrency = new Map<string, number>();

    for (const group of groups) {
      countsByStatus.set(
        group.status,
        (countsByStatus.get(group.status) ?? 0) + group._count._all,
      );
      if (group.status === OrderStatus.DELIVERED) {
        deliveredSpendByCurrency.set(
          group.currency,
          (deliveredSpendByCurrency.get(group.currency) ?? 0) +
            (group._sum.total?.toNumber() ?? 0),
        );
      }
    }

    const ordersByStatus = [...countsByStatus].map(([status, count]) => ({
      status,
      count,
    }));
    return {
      success: true,
      message: 'Customer analytics retrieved',
      data: {
        totalOrders: ordersByStatus.reduce(
          (total, item) => total + item.count,
          0,
        ),
        deliveredOrders: countsByStatus.get(OrderStatus.DELIVERED) ?? 0,
        deliveredSpendByCurrency: [...deliveredSpendByCurrency].map(
          ([currency, total]) => ({ currency, total }),
        ),
        ordersByStatus,
      },
      meta: null,
    };
  }

  async listAdminOrders(query: AdminOrdersQueryDto) {
    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.reviewRequired !== undefined
        ? { cancellationReviewRequired: query.reviewRequired }
        : {}),
    };
    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderDetailInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      ...this.paginatedResponse(orders, query, total),
      message: 'Admin orders retrieved',
    };
  }

  async getAdminOrder(orderNumber: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      include: orderDetailInclude,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return this.orderResponse(order);
  }

  async reviewAdminOrder(
    orderNumber: string,
    reviewerUserId: string,
    input: ReviewAdminOrderDto,
  ) {
    const current = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: {
        id: true,
        status: true,
        cancellationReviewRequired: true,
      },
    });
    if (!current) {
      throw new NotFoundException('Order not found');
    }
    if (!current.cancellationReviewRequired) {
      throw new ConflictException(
        'This order has no outstanding Admin cancellation review',
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.order.updateMany({
        where: {
          id: current.id,
          status: current.status,
          cancellationReviewRequired: true,
        },
        data: { cancellationReviewRequired: false },
      });
      if (changed.count !== 1) {
        throw new ConflictException(
          'Order changed during review; reload and try again',
        );
      }
      await transaction.orderStatusHistory.create({
        data: {
          orderId: current.id,
          oldStatus: current.status,
          newStatus: current.status,
          actorUserId: reviewerUserId,
          note: `Admin follow-up: ${input.note}`,
        },
      });
    });

    return this.getAdminOrder(orderNumber);
  }

  async getCustomerOrder(userId: string, orderNumber: string) {
    const order = await this.prisma.order.findFirst({
      where: { orderNumber, customerId: userId },
      include: orderDetailInclude,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.orderResponse(order);
  }

  async cancelCustomerOrder(
    orderNumber: string,
    reason: string,
    userId?: string,
    guestOrderToken?: string,
  ) {
    let orderId: string | undefined;
    if (userId) {
      const ownedOrder = await this.prisma.order.findFirst({
        where: { orderNumber, customerId: userId },
        select: { id: true },
      });
      orderId = ownedOrder?.id;
    } else if (guestOrderToken) {
      orderId = await this.checkoutsService.validateGuestAccess(
        orderNumber,
        guestOrderToken,
      );
    } else {
      throw new UnauthorizedException(
        'Customer or guest order access required',
      );
    }
    if (!orderId) {
      throw new NotFoundException('Order not found');
    }

    const current = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        status: true,
        orderNumber: true,
        supplier: { select: { ownerUserId: true } },
      },
    });
    if (!current) {
      throw new NotFoundException('Order not found');
    }
    if (current.status === OrderStatus.CANCELLED) {
      return this.getOrderById(orderId);
    }

    const reviewStatuses: OrderStatus[] = [
      OrderStatus.SHIPPED,
      OrderStatus.AWAITING_CUSTOMER_CONFIRMATION,
      OrderStatus.DELIVERED,
    ];
    const reviewRequired = reviewStatuses.includes(current.status);

    await this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.order.updateMany({
        where: { id: orderId, status: current.status },
        data: {
          status: OrderStatus.CANCELLED,
          cancellationReason: reason.trim(),
          cancellationReviewRequired: reviewRequired,
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException(
          'Order status changed; reload the order before retrying',
        );
      }

      await transaction.orderStatusHistory.create({
        data: {
          orderId,
          oldStatus: current.status,
          newStatus: OrderStatus.CANCELLED,
          ...(userId ? { actorUserId: userId } : {}),
          note: reviewRequired
            ? `Cancellation request requires Admin follow-up: ${reason.trim()}`
            : `Customer cancellation: ${reason.trim()}`,
        },
      });
      if (current.supplier.ownerUserId !== userId) {
        await this.notifications.createInTransaction(transaction, {
          recipientUserId: current.supplier.ownerUserId,
          category: NotificationCategory.ORDER,
          title: 'Order cancelled',
          body: `Order ${current.orderNumber} was cancelled by the customer.`,
        });
      }
    });

    return this.getOrderById(orderId);
  }

  async confirmCustomerDelivery(
    orderNumber: string,
    userId?: string,
    guestOrderToken?: string,
  ) {
    let orderId: string | undefined;
    if (userId) {
      const order = await this.prisma.order.findFirst({
        where: { orderNumber, customerId: userId },
        select: { id: true },
      });
      orderId = order?.id;
    } else if (guestOrderToken) {
      orderId = await this.checkoutsService.validateGuestAccess(
        orderNumber,
        guestOrderToken,
      );
    } else {
      throw new UnauthorizedException(
        'Customer or guest order access required',
      );
    }
    if (!orderId) {
      throw new NotFoundException('Order not found');
    }

    const current = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    if (!current) {
      throw new NotFoundException('Order not found');
    }
    if (current.status === OrderStatus.DELIVERED) {
      return this.getOrderById(orderId);
    }
    if (current.status !== OrderStatus.AWAITING_CUSTOMER_CONFIRMATION) {
      throw new ConflictException(
        'Delivery can only be confirmed after the supplier marks the order as awaiting confirmation',
      );
    }

    await this.transition(
      orderId,
      current.status,
      OrderStatus.DELIVERED,
      userId,
      'Customer confirmed delivery',
    );
    return this.getOrderById(orderId);
  }

  async getCustomerReceipt(userId: string, orderNumber: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        orderNumber,
        OR: [{ customerId: userId }, { supplier: { ownerUserId: userId } }],
      },
      select: {
        orderNumber: true,
        status: true,
        createdAt: true,
        subtotal: true,
        total: true,
        currency: true,
        customerSnapshot: true,
        deliverySnapshot: true,
        supplier: { select: { businessName: true } },
        checkout: { select: { paymentMethod: true } },
        items: {
          select: {
            productSnapshot: true,
            unitPrice: true,
            quantity: true,
            lineTotal: true,
            currency: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        receipt: {
          select: {
            secureUrl: true,
          },
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return {
      success: true,
      message: 'Printable receipt data retrieved',
      data: {
        orderNumber: order.orderNumber,
        status: order.status,
        createdAt: order.createdAt,
        supplier: order.supplier.businessName,
        customer: order.customerSnapshot,
        delivery: order.deliverySnapshot,
        paymentMethod: order.checkout.paymentMethod,
        subtotal: order.subtotal.toNumber(),
        total: order.total.toNumber(),
        currency: order.currency,
        items: order.items.map((item) => ({
          product: item.productSnapshot,
          unitPrice: item.unitPrice.toNumber(),
          quantity: item.quantity,
          lineTotal: item.lineTotal.toNumber(),
          currency: item.currency,
        })),
        receiptReady: Boolean(order.receipt?.secureUrl),
      },
      meta: null,
    };
  }

  async listSupplierOrders(userId: string, query: PaginationQueryDto) {
    const supplier = await this.getSupplier(userId);
    const where: Prisma.OrderWhereInput = { supplierId: supplier.id };
    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderDetailInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);

    return this.paginatedResponse(orders, query, total);
  }

  async getSupplierOrder(userId: string, orderNumber: string) {
    const supplier = await this.getSupplier(userId);
    const order = await this.prisma.order.findFirst({
      where: { orderNumber, supplierId: supplier.id },
      include: orderDetailInclude,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.orderResponse(order);
  }

  async markSupplierOrderRead(userId: string, orderNumber: string) {
    const supplier = await this.getSupplier(userId);
    const updated = await this.prisma.order.updateMany({
      where: { orderNumber, supplierId: supplier.id },
      data: { supplierReadAt: new Date() },
    });
    if (updated.count !== 1) {
      throw new NotFoundException('Order not found');
    }

    return this.getSupplierOrder(userId, orderNumber);
  }

  async updateSupplierOrderStatus(
    userId: string,
    orderNumber: string,
    input: SupplierOrderStatusDto,
  ) {
    const supplier = await this.getSupplier(userId);
    const order = await this.prisma.order.findFirst({
      where: { orderNumber, supplierId: supplier.id },
      select: { id: true, status: true },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status === input.status) {
      return this.getSupplierOrder(userId, orderNumber);
    }

    const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
      [OrderStatus.PENDING]: OrderStatus.CONFIRMED,
      [OrderStatus.CONFIRMED]: OrderStatus.PROCESSING,
      [OrderStatus.PROCESSING]: OrderStatus.SHIPPED,
      [OrderStatus.SHIPPED]: OrderStatus.AWAITING_CUSTOMER_CONFIRMATION,
    };
    if (nextStatus[order.status] !== input.status) {
      throw new ConflictException(
        `Invalid order transition from ${order.status} to ${input.status}`,
      );
    }

    await this.transition(
      order.id,
      order.status,
      input.status,
      userId,
      `Supplier updated order to ${input.status}`,
    );
    return this.getSupplierOrder(userId, orderNumber);
  }

  async getGuestOrder(orderNumber: string, guestOrderToken: string) {
    const orderId = await this.checkoutsService.validateGuestAccess(
      orderNumber,
      guestOrderToken,
    );
    return this.getOrderById(orderId);
  }

  async getGuestReceipt(orderNumber: string, guestOrderToken: string) {
    await this.checkoutsService.validateGuestAccess(
      orderNumber,
      guestOrderToken,
    );
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: {
        status: true,
        createdAt: true,
        orderNumber: true,
        subtotal: true,
        total: true,
        currency: true,
        customerSnapshot: true,
        deliverySnapshot: true,
        supplier: { select: { businessName: true } },
        checkout: { select: { paymentMethod: true } },
        items: {
          select: {
            productSnapshot: true,
            unitPrice: true,
            quantity: true,
            lineTotal: true,
            currency: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        receipt: {
          select: {
            secureUrl: true,
          },
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return {
      success: true,
      message: 'Printable receipt data retrieved',
      data: {
        orderNumber: order.orderNumber,
        status: order.status,
        createdAt: order.createdAt,
        supplier: order.supplier.businessName,
        customer: order.customerSnapshot,
        delivery: order.deliverySnapshot,
        paymentMethod: order.checkout.paymentMethod,
        subtotal: order.subtotal.toNumber(),
        total: order.total.toNumber(),
        currency: order.currency,
        items: order.items.map((item) => ({
          product: item.productSnapshot,
          unitPrice: item.unitPrice.toNumber(),
          quantity: item.quantity,
          lineTotal: item.lineTotal.toNumber(),
          currency: item.currency,
        })),
        receiptReady: Boolean(order.receipt?.secureUrl),
      },
      meta: null,
    };
  }

  private async getSupplier(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: {
        ownerUserId: userId,
        status: SupplierStatus.APPROVED,
        owner: { status: AccountStatus.ACTIVE, deletedAt: null },
      },
      select: { id: true },
    });
    if (!supplier) {
      throw new ForbiddenException('An approved supplier profile is required');
    }

    return supplier;
  }

  private async getOrderById(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: orderDetailInclude,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.orderResponse(order);
  }

  private async transition(
    orderId: string,
    current: OrderStatus,
    next: OrderStatus,
    actorUserId: string | undefined,
    note: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { orderNumber: true, customerId: true },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.order.updateMany({
        where: { id: orderId, status: current },
        data: { status: next },
      });
      if (updated.count !== 1) {
        throw new ConflictException(
          'Order status changed; reload the order before retrying',
        );
      }

      await transaction.orderStatusHistory.create({
        data: {
          orderId,
          oldStatus: current,
          newStatus: next,
          ...(actorUserId ? { actorUserId } : {}),
          note,
        },
      });
      if (order.customerId && order.customerId !== actorUserId) {
        await this.notifications.createInTransaction(transaction, {
          recipientUserId: order.customerId,
          category: NotificationCategory.ORDER,
          title: 'Order status updated',
          body: `Order ${order.orderNumber} status is now ${next}.`,
        });
      }
    });
  }

  private orderResponse(
    order: Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>,
  ) {
    return {
      success: true,
      message: 'Order retrieved',
      data: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        subtotal: order.subtotal.toNumber(),
        total: order.total.toNumber(),
        currency: order.currency,
        customer: order.customerSnapshot,
        delivery: order.deliverySnapshot,
        supplier: {
          id: order.supplier.id,
          businessName: order.supplier.businessName,
          username: order.supplier.username,
        },
        items: order.items.map((item) => ({
          productId: item.productId,
          snapshot: item.productSnapshot,
          unitPrice: item.unitPrice.toNumber(),
          quantity: item.quantity,
          lineTotal: item.lineTotal.toNumber(),
          currency: item.currency,
        })),
        statusHistory: order.statusHistory.map((event) => ({
          oldStatus: event.oldStatus,
          newStatus: event.newStatus,
          actorUserId: event.actorUserId,
          note: event.note,
          createdAt: event.createdAt,
        })),
        supplierReadAt: order.supplierReadAt,
        cancellation: order.cancellationReason
          ? {
              reason: order.cancellationReason,
              reviewRequired: order.cancellationReviewRequired,
            }
          : null,
        receipt: {
          generationState: order.receipt?.generationState ?? 'PENDING',
          generatedAt: order.receipt?.generatedAt ?? null,
        },
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      },
      meta: null,
    };
  }

  private paginatedResponse(
    orders: Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>[],
    query: PaginationQueryDto,
    total: number,
  ) {
    return {
      success: true,
      message: 'Orders retrieved',
      data: orders.map((order) => this.orderResponse(order).data),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }
}
