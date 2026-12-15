import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  ContentStatus,
  OrderStatus,
  Prisma,
  ProductStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/engagement.dto';
import { EngagementService } from './engagement.service';

const user: AuthenticatedUser = {
  id: 'customer-id',
  firebaseUid: 'firebase-user-id',
  email: null,
  phone: null,
  fullName: null,
  preferredLanguage: 'en',
  isSuperAdmin: false,
};

describe('EngagementService', () => {
  it('scopes customer question lists to the authenticated customer', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'question-id' }]);
    const count = jest.fn().mockResolvedValue(1);
    const prisma = {
      productQuestion: { findMany, count },
      $transaction: jest.fn((queries: Promise<unknown>[]) =>
        Promise.all(queries),
      ),
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    const result = await service.listCustomerQuestions(
      user.id,
      Object.assign(new PaginationQueryDto(), { page: 2, pageSize: 5 }),
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: user.id },
        skip: 5,
        take: 5,
      }),
    );
    expect(result.data).toEqual([{ id: 'question-id' }]);
    expect(result.meta).toMatchObject({ page: 2, pageSize: 5, total: 1 });
  });

  it('requires an approved supplier before listing supplier reviews', async () => {
    const findMany = jest.fn();
    const prisma = {
      supplier: { findFirst: jest.fn().mockResolvedValue(null) },
      productReview: { findMany },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await expect(
      service.listSupplierReviews(user.id, new PaginationQueryDto()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('scopes supplier review lists to products owned by the approved supplier', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'review-id' }]);
    const count = jest.fn().mockResolvedValue(1);
    const findSupplier = jest.fn().mockResolvedValue({ id: 'supplier-id' });
    const prisma = {
      supplier: { findFirst: findSupplier },
      productReview: { findMany, count },
      $transaction: jest.fn((queries: Promise<unknown>[]) =>
        Promise.all(queries),
      ),
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await service.listSupplierReviews(user.id, new PaginationQueryDto());

    expect(findSupplier).toHaveBeenCalledWith({
      where: {
        ownerUserId: user.id,
        status: 'APPROVED',
        owner: { status: 'ACTIVE', deletedAt: null },
      },
      select: { id: true },
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { product: { is: { supplierId: 'supplier-id' } } },
      }),
    );
    expect(count).toHaveBeenCalledWith({
      where: { product: { is: { supplierId: 'supplier-id' } } },
    });
  });

  it('only creates reviews after a delivered purchase of the product', async () => {
    const create = jest.fn();
    const orderItemFindFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }) },
      orderItem: { findFirst: orderItemFindFirst },
      productReview: { create },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await expect(
      service.createReview(
        user.id,
        'product-id',
        Object.assign(new CreateReviewDto(), { rating: 5 }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(orderItemFindFirst).toHaveBeenCalledWith({
      where: {
        productId: 'product-id',
        order: { customerId: user.id, status: OrderStatus.DELIVERED },
      },
      select: { id: true },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('creates a review when a delivered matching order exists', async () => {
    const create = jest.fn().mockResolvedValue({
      id: 'review-id',
      rating: 5,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }) },
      orderItem: { findFirst: jest.fn().mockResolvedValue({ id: 'item-id' }) },
      productReview: { create },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await service.createReview(
      user.id,
      'product-id',
      Object.assign(new CreateReviewDto(), { rating: 5 }),
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          productId: 'product-id',
          userId: user.id,
          rating: 5,
          title: null,
          body: '',
        },
      }),
    );
  });

  it('returns only star-rating data in public review lists', async () => {
    const findMany = jest
      .fn()
      .mockResolvedValue([
        { id: 'review-id', rating: 4, createdAt: new Date() },
      ]);
    const count = jest.fn().mockResolvedValue(1);
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }) },
      productReview: { findMany, count },
      $transaction: jest.fn((queries: Promise<unknown>[]) =>
        Promise.all(queries),
      ),
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await service.listPublicReviews('product-id', new PaginationQueryDto());

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          id: true,
          rating: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    );
  });

  it('rejects concurrent duplicate rating submissions', async () => {
    const create = jest.fn().mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Duplicate rating', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }) },
      orderItem: { findFirst: jest.fn().mockResolvedValue({ id: 'item-id' }) },
      productReview: { create },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await expect(
      service.createReview(
        user.id,
        'product-id',
        Object.assign(new CreateReviewDto(), { rating: 5 }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('only allows a delivered customer without an existing rating to rate', async () => {
    const findDeliveredPurchase = jest
      .fn()
      .mockResolvedValue({ id: 'item-id' });
    const findExistingReview = jest.fn().mockResolvedValue(null);
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }) },
      orderItem: { findFirst: findDeliveredPurchase },
      productReview: { findUnique: findExistingReview },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    const result = await service.getReviewEligibility(user.id, 'product-id');

    expect(result.data).toEqual({
      eligible: true,
      hasDeliveredPurchase: true,
      alreadyReviewed: false,
    });
    expect(findDeliveredPurchase).toHaveBeenCalledWith({
      where: {
        productId: 'product-id',
        order: { customerId: user.id, status: OrderStatus.DELIVERED },
      },
      select: { id: true },
    });
    expect(findExistingReview).toHaveBeenCalledWith({
      where: { productId_userId: { productId: 'product-id', userId: user.id } },
      select: { id: true },
    });
  });

  it('does not allow a second rating even after the first was removed', async () => {
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-id' }) },
      orderItem: { findFirst: jest.fn().mockResolvedValue({ id: 'item-id' }) },
      productReview: {
        findUnique: jest.fn().mockResolvedValue({ id: 'removed-review-id' }),
      },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    const result = await service.getReviewEligibility(user.id, 'product-id');

    expect(result.data).toEqual({
      eligible: false,
      hasDeliveredPurchase: true,
      alreadyReviewed: true,
    });
  });

  it('does not let a customer delete a submitted rating', async () => {
    const deleteReview = jest.fn();
    const updateReview = jest.fn();
    const prisma = {
      productReview: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'review-id',
          userId: user.id,
        }),
        delete: deleteReview,
        update: updateReview,
      },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await expect(
      service.deleteReview(user, 'review-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(deleteReview).not.toHaveBeenCalled();
    expect(updateReview).not.toHaveBeenCalled();
  });

  it('moderates a rating without deleting the one-time rating record', async () => {
    const updateReview = jest.fn().mockResolvedValue({
      id: 'review-id',
      status: ContentStatus.REMOVED,
    });
    const deleteReview = jest.fn();
    const moderator = { ...user, id: 'moderator-id', isSuperAdmin: true };
    const prisma = {
      productReview: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'review-id',
          userId: user.id,
        }),
        update: updateReview,
        delete: deleteReview,
      },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await service.deleteReview(moderator, 'review-id');

    expect(updateReview).toHaveBeenCalledWith({
      where: { id: 'review-id' },
      data: { status: ContentStatus.REMOVED },
      select: { id: true, status: true },
    });
    expect(deleteReview).not.toHaveBeenCalled();
  });

  it('only permits the owning supplier to reply to a question', async () => {
    const create = jest.fn();
    const prisma = {
      productQuestion: {
        findUnique: jest.fn().mockResolvedValue({
          status: ContentStatus.VISIBLE,
          product: {
            status: ProductStatus.PUBLISHED,
            supplier: {
              ownerUserId: 'other-user',
              status: 'APPROVED',
            },
          },
        }),
      },
      questionReply: { create },
    } as unknown as PrismaService;
    const service = new EngagementService(prisma);

    await expect(
      service.createReply(user.id, 'question-id', { body: 'Answer' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(create).not.toHaveBeenCalled();
  });
});
