import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePlanDto } from './dto/plan.dto';
import { PlansService } from './plans.service';

describe('PlansService', () => {
  it('only exposes plans explicitly activated by Admin', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      supplierPlan: { findMany },
    } as unknown as PrismaService;
    const service = new PlansService(prisma);

    await expect(service.listPublic()).resolves.toMatchObject({
      success: true,
      data: [],
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  it('creates plans inactive unless explicitly configured otherwise', async () => {
    type CreatePlanArgs = { data: Prisma.SupplierPlanUncheckedCreateInput };
    const create = jest.fn<Promise<unknown>, [CreatePlanArgs]>();
    create.mockImplementation(({ data }) =>
      Promise.resolve({
        id: 'plan-id',
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
        price: { toNumber: () => 250 },
      }),
    );
    const prisma = {
      supplierPlan: { create },
    } as unknown as PrismaService;
    const service = new PlansService(prisma);
    const input = Object.assign(new CreatePlanDto(), {
      name: 'Starter',
      price: 250,
      durationDays: 30,
    });

    await service.createPlan(input);

    const createdData = create.mock.calls[0][0].data;
    expect(createdData.isActive).toBe(false);
    expect(createdData.price).toBe(250);
    expect(createdData.productLimit).toBeNull();
  });

  it('snapshots plan terms and leaves subscription requests pending', async () => {
    const price = { toNumber: () => 250 };
    const plan = {
      id: 'plan-id',
      name: 'Starter',
      price,
      currency: 'EGP',
      durationDays: 30,
      productLimit: 10,
      supportsBulkImport: false,
    };
    type CreateRequestArgs = {
      data: Prisma.SupplierSubscriptionRequestUncheckedCreateInput;
    };
    const createRequest = jest.fn<Promise<unknown>, [CreateRequestArgs]>();
    createRequest.mockImplementation(({ data }) =>
      Promise.resolve({
        id: 'request-id',
        ...data,
        status: 'PENDING',
        reviewedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        plan,
      }),
    );
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      supplierPlan: {
        findFirst: jest.fn().mockResolvedValue(plan),
      },
      supplierSubscriptionRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createRequest,
      },
    } as unknown as PrismaService;
    const service = new PlansService(prisma);

    const result = await service.createSubscriptionRequest('user-id', {
      planId: 'plan-id',
    });

    const requestData = createRequest.mock.calls[0][0].data;
    expect(requestData.planId).toBe('plan-id');
    expect(requestData.priceAtRequest).toBe(price);
    expect(requestData.durationDays).toBe(30);
    expect(requestData.productLimit).toBe(10);
    expect(result.data).toMatchObject({ status: 'PENDING' });
  });

  it('does not create manual payment requests for the non-expiring Free plan', async () => {
    const createRequest = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      supplierPlan: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'free-plan-id',
          name: 'Free',
          price: new Prisma.Decimal(0),
          durationDays: null,
          currency: 'EGP',
          productLimit: 10,
          supportsBulkImport: false,
        }),
      },
      supplierSubscriptionRequest: {
        findFirst: jest.fn(),
        create: createRequest,
      },
    } as unknown as PrismaService;
    const service = new PlansService(prisma);

    await expect(
      service.createSubscriptionRequest('user-id', { planId: 'free-plan-id' }),
    ).rejects.toThrow(ConflictException);
    expect(createRequest).not.toHaveBeenCalled();
  });
});
