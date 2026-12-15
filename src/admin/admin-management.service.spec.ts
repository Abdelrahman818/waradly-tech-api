import { ConflictException, NotFoundException } from '@nestjs/common';
import { AccountStatus, Prisma, SupplierStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminManagementService } from './admin-management.service';

describe('AdminManagementService', () => {
  it('prevents suspending the configured Super Admin account', async () => {
    const update = jest.fn();
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-id',
          status: AccountStatus.ACTIVE,
          isSuperAdmin: true,
        }),
        update,
      },
    } as unknown as PrismaService;
    const service = new AdminManagementService(prisma);

    await expect(
      service.updateUserStatus('user-id', {
        status: AccountStatus.SUSPENDED,
      }),
    ).rejects.toThrow(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });

  it('does not approve a supplier whose owner is suspended', async () => {
    const update = jest.fn();
    const prisma = {
      supplier: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'supplier-id',
          owner: { status: AccountStatus.SUSPENDED, deletedAt: null },
        }),
        update,
      },
    } as unknown as PrismaService;
    const service = new AdminManagementService(prisma);

    await expect(
      service.updateSupplierStatus('supplier-id', {
        status: SupplierStatus.APPROVED,
      }),
    ).rejects.toThrow(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });

  it('activates the permanent Free plan after supplier approval', async () => {
    type RequestCreateArgs = {
      data: Prisma.SupplierSubscriptionRequestUncheckedCreateInput;
      select: Prisma.SupplierSubscriptionRequestSelect;
    };
    type SubscriptionCreateArgs = {
      data: Prisma.SupplierSubscriptionUncheckedCreateInput;
    };
    const requestCreate = jest
      .fn<Promise<unknown>, [RequestCreateArgs]>()
      .mockResolvedValue({ id: 'request-id' });
    const subscriptionCreate = jest
      .fn<Promise<unknown>, [SubscriptionCreateArgs]>()
      .mockResolvedValue({});
    const supplierUpdate = jest.fn().mockResolvedValue({ id: 'supplier-id' });
    const transaction = {
      supplier: { update: supplierUpdate },
      supplierPlan: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'free-plan-id',
          name: 'Free',
          price: { toNumber: () => 0 },
          currency: 'EGP',
          durationDays: null,
          productLimit: 10,
          supportsBulkImport: false,
        }),
      },
      supplierSubscription: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: subscriptionCreate,
      },
      supplierSubscriptionRequest: { create: requestCreate },
    };
    const prisma = {
      supplier: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'supplier-id',
          owner: { status: AccountStatus.ACTIVE, deletedAt: null },
        }),
      },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new AdminManagementService(prisma);

    await service.updateSupplierStatus('supplier-id', {
      status: SupplierStatus.APPROVED,
    });

    const requestData = requestCreate.mock.calls[0][0].data;
    const subscriptionData = subscriptionCreate.mock.calls[0][0].data;
    expect(requestData.supplierId).toBe('supplier-id');
    expect(requestData.planId).toBe('free-plan-id');
    expect(requestData.status).toBe('APPROVED');
    expect(requestData.durationDays).toBeNull();
    expect(requestData.productLimit).toBe(10);
    expect(subscriptionData.supplierId).toBe('supplier-id');
    expect(subscriptionData.planId).toBe('free-plan-id');
    expect(subscriptionData.requestId).toBe('request-id');
    expect(subscriptionData.endsAt).toBeNull();
    expect(subscriptionData.productLimit).toBe(10);
  });

  it('only returns a customer record for users with a customer profile', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      user: { findFirst },
    } as unknown as PrismaService;
    const service = new AdminManagementService(prisma);

    await expect(service.getCustomer('user-id')).rejects.toThrow(
      NotFoundException,
    );
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-id', customerProfile: { isNot: null } },
      }),
    );
  });
});
