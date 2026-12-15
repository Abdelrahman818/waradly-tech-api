import { BadRequestException, ConflictException } from '@nestjs/common';
import { SupplierPromotionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PromotionsService } from './promotions.service';

describe('PromotionsService', () => {
  it('creates a pending promotion for an owned published product', async () => {
    const createPromotion = jest.fn().mockResolvedValue({
      id: 'promotion-id',
      status: SupplierPromotionStatus.PENDING,
      paymentRequests: [],
    });
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }),
      },
      supplierPromotion: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createPromotion,
      },
    } as unknown as PrismaService;
    const service = new PromotionsService(prisma);

    await service.create('owner-id', { productId: 'product-id' });

    expect(createPromotion).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          supplierId: 'supplier-id',
          productId: 'product-id',
          renewalOfId: null,
        },
      }),
    );
  });

  it('does not allow a promotion request for another supplier product', async () => {
    const createPromotion = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      product: { findFirst: jest.fn().mockResolvedValue(null) },
      supplierPromotion: { create: createPromotion },
    } as unknown as PrismaService;
    const service = new PromotionsService(prisma);

    await expect(
      service.create('owner-id', { productId: 'another-product-id' }),
    ).rejects.toThrow('Published supplier product not found');
    expect(createPromotion).not.toHaveBeenCalled();
  });

  it('requires a reason before rejecting a promotion', async () => {
    const updatePromotion = jest.fn();
    const prisma = {
      supplierPromotion: { updateMany: updatePromotion },
    } as unknown as PrismaService;
    const service = new PromotionsService(prisma);

    await expect(
      service.decide('promotion-id', 'reviewer-id', { approved: false }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(updatePromotion).not.toHaveBeenCalled();
  });

  it('rejects duplicate open promotions for the same product', async () => {
    const createPromotion = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }),
      },
      supplierPromotion: {
        findFirst: jest.fn().mockResolvedValue({ id: 'existing-id' }),
        create: createPromotion,
      },
    } as unknown as PrismaService;
    const service = new PromotionsService(prisma);

    await expect(
      service.create('owner-id', { productId: 'product-id' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(createPromotion).not.toHaveBeenCalled();
  });
});
