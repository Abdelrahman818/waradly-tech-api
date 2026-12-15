import { ConflictException } from '@nestjs/common';
import { OrderStatus, Prisma, SupplierStatus } from '@prisma/client';
import { CheckoutsService } from '../checkouts/checkouts.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';

function createNotificationsServiceMock() {
  return {
    createInTransaction: jest.fn().mockResolvedValue(null),
  } as unknown as NotificationsService;
}

describe('OrdersService', () => {
  it('calculates purchasing analytics only from the current customer orders', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      {
        status: OrderStatus.DELIVERED,
        currency: 'EGP',
        _count: { _all: 2 },
        _sum: { total: new Prisma.Decimal(300) },
      },
      {
        status: OrderStatus.CANCELLED,
        currency: 'USD',
        _count: { _all: 1 },
        _sum: { total: new Prisma.Decimal(80) },
      },
    ]);
    const prisma = {
      order: { groupBy },
    } as unknown as PrismaService;
    const service = new OrdersService(
      prisma,
      {} as CheckoutsService,
      createNotificationsServiceMock(),
    );

    const result = await service.customerAnalytics('customer-id');

    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { customerId: 'customer-id' } }),
    );
    expect(result.data).toEqual({
      totalOrders: 3,
      deliveredOrders: 2,
      deliveredSpendByCurrency: [{ currency: 'EGP', total: 300 }],
      ordersByStatus: [
        { status: OrderStatus.DELIVERED, count: 2 },
        { status: OrderStatus.CANCELLED, count: 1 },
      ],
    });
  });

  it('rejects skipping a supplier order status', async () => {
    const prismaMock = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({
          id: '00000000-0000-4000-8000-000000000001',
          status: SupplierStatus.APPROVED,
        }),
      },
      order: {
        findFirst: jest.fn().mockResolvedValue({
          id: '00000000-0000-4000-8000-000000000002',
          status: OrderStatus.PENDING,
        }),
      },
      $transaction: jest.fn(),
    };
    const checkoutsServiceMock = {
      validateGuestAccess: jest.fn(),
    };
    const service = new OrdersService(
      prismaMock as unknown as PrismaService,
      checkoutsServiceMock as unknown as CheckoutsService,
      createNotificationsServiceMock(),
    );

    await expect(
      service.updateSupplierOrderStatus(
        '00000000-0000-4000-8000-000000000003',
        'ORD-EXAMPLE',
        { status: 'PROCESSING' },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('records an Admin follow-up without changing order status', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const historyCreate = jest.fn().mockResolvedValue({});
    const transaction = {
      order: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      orderStatusHistory: { create: historyCreate },
    };
    const detail = {
      id: 'order-id',
      orderNumber: 'ORD-EXAMPLE',
      status: OrderStatus.CANCELLED,
      subtotal: new Prisma.Decimal(100),
      total: new Prisma.Decimal(100),
      currency: 'EGP',
      customerSnapshot: {},
      deliverySnapshot: {},
      supplier: {
        id: 'supplier-id',
        businessName: 'Supplier',
        username: 'supplier',
        ownerUserId: 'owner-id',
      },
      items: [],
      statusHistory: [],
      supplierReadAt: null,
      cancellationReason: 'Customer request',
      cancellationReviewRequired: false,
      receipt: null,
      createdAt: now,
      updatedAt: now,
    };
    const orderFindUnique = jest
      .fn()
      .mockResolvedValueOnce({
        id: 'order-id',
        status: OrderStatus.CANCELLED,
        cancellationReviewRequired: true,
      })
      .mockResolvedValueOnce(detail);
    const prisma = {
      order: { findUnique: orderFindUnique },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const checkoutsService = {
      validateGuestAccess: jest.fn(),
    } as unknown as CheckoutsService;
    const service = new OrdersService(
      prisma,
      checkoutsService,
      createNotificationsServiceMock(),
    );

    await service.reviewAdminOrder('ORD-EXAMPLE', 'admin-id', {
      note: 'Follow-up completed',
    });

    expect(transaction.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'order-id',
        status: OrderStatus.CANCELLED,
        cancellationReviewRequired: true,
      },
      data: { cancellationReviewRequired: false },
    });
    expect(historyCreate).toHaveBeenCalledWith({
      data: {
        orderId: 'order-id',
        oldStatus: OrderStatus.CANCELLED,
        newStatus: OrderStatus.CANCELLED,
        actorUserId: 'admin-id',
        note: 'Admin follow-up: Follow-up completed',
      },
    });
  });

  it('rejects review when an order has no outstanding follow-up', async () => {
    const transaction = jest.fn();
    const prisma = {
      order: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'order-id',
          status: OrderStatus.CANCELLED,
          cancellationReviewRequired: false,
        }),
      },
      $transaction: transaction,
    } as unknown as PrismaService;
    const checkoutsService = {
      validateGuestAccess: jest.fn(),
    } as unknown as CheckoutsService;
    const service = new OrdersService(
      prisma,
      checkoutsService,
      createNotificationsServiceMock(),
    );

    await expect(
      service.reviewAdminOrder('ORD-EXAMPLE', 'admin-id', {
        note: 'Follow-up completed',
      }),
    ).rejects.toThrow(ConflictException);
    expect(transaction).not.toHaveBeenCalled();
  });
});
