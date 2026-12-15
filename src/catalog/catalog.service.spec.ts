import { BadRequestException } from '@nestjs/common';
import { Prisma, ProductCondition, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from './catalog.service';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import { ProductQueryDto, ProductSort } from './dto/product-query.dto';

describe('CatalogService', () => {
  it('paginates and maps decimal prices and primary images for public listings', async () => {
    const findMany = jest
      .fn<Promise<unknown[]>, [Prisma.ProductFindManyArgs]>()
      .mockResolvedValue([
        {
          slug: 'managed-network-switch',
          price: new Prisma.Decimal('8450.00'),
          images: [
            {
              secureUrl: 'https://cdn.example.test/switch.webp',
              altTextEn: 'Managed switch',
              altTextAr: null,
              sortOrder: 0,
              isPrimary: true,
            },
          ],
        },
      ]);
    const count = jest.fn().mockResolvedValue(1);
    const prisma = {
      product: { findMany, count },
    } as unknown as PrismaService;
    const service = new CatalogService(prisma);
    const query = Object.assign(new ProductQueryDto(), {
      page: 2,
      pageSize: 5,
      category: 'networking',
      condition: ProductCondition.NEW,
      minPrice: 500,
      maxPrice: 9000,
      sort: ProductSort.PRICE_ASC,
    });

    const result = await service.listProducts(query);

    expect(result).toMatchObject({
      success: true,
      data: [
        {
          slug: 'managed-network-switch',
          price: 8450,
          imageUrl: 'https://cdn.example.test/switch.webp',
        },
      ],
      meta: { page: 2, pageSize: 5, total: 1, totalPages: 1 },
    });
    const findManyArgs = findMany.mock.calls[0][0];
    expect(findManyArgs).toMatchObject({
      skip: 5,
      take: 5,
      orderBy: [{ price: 'asc' }, { id: 'asc' }],
      where: {
        status: ProductStatus.PUBLISHED,
        condition: ProductCondition.NEW,
        category: { is: { slug: 'networking', isActive: true } },
        price: { gte: 500, lte: 9000 },
      },
    });
  });

  it('marks only currently active paid placements as sponsored', async () => {
    const now = Date.now();
    const findMany = jest
      .fn<Promise<unknown[]>, [Prisma.ProductFindManyArgs]>()
      .mockResolvedValue([
        {
          slug: 'active-promotion',
          price: new Prisma.Decimal('100'),
          images: [],
          supplier: {
            isVerified: true,
            verifiedUntil: new Date(now - 60_000),
          },
          promotions: [
            {
              startsAt: new Date(now - 60_000),
              endsAt: new Date(now + 60_000),
            },
          ],
        },
        {
          slug: 'expired-promotion',
          price: new Prisma.Decimal('200'),
          images: [],
          promotions: [
            {
              startsAt: new Date(now - 120_000),
              endsAt: new Date(now - 60_000),
            },
          ],
        },
      ]);
    const prisma = {
      product: { findMany, count: jest.fn().mockResolvedValue(2) },
    } as unknown as PrismaService;
    const service = new CatalogService(prisma);

    const result = await service.listProducts(new ProductQueryDto());

    expect(result.data).toMatchObject([
      {
        slug: 'active-promotion',
        isSponsored: true,
        supplier: { isVerified: false },
      },
      { slug: 'expired-promotion', isSponsored: false },
    ]);
  });

  it('exposes supplier contact phones only while verification is active', async () => {
    const findMany = jest
      .fn<Promise<unknown[]>, [Prisma.SupplierFindManyArgs]>()
      .mockResolvedValue([
        {
          id: 'verified-supplier',
          businessName: 'Verified supplier',
          username: 'verified-supplier',
          description: null,
          logoUrl: 'https://cdn.example.test/verified.webp',
          governorate: 'Cairo',
          city: 'Nasr City',
          isVerified: true,
          verifiedUntil: new Date(Date.now() + 60_000),
          owner: { phone: '+201100245154' },
          subscriptions: [],
        },
        {
          id: 'unverified-supplier',
          businessName: 'Unverified supplier',
          username: 'unverified-supplier',
          description: null,
          logoUrl: null,
          governorate: null,
          city: null,
          isVerified: true,
          verifiedUntil: new Date(Date.now() - 60_000),
          owner: { phone: '+201100000000' },
          subscriptions: [],
        },
        {
          id: 'paid-supplier',
          businessName: 'Paid supplier',
          username: 'paid-supplier',
          description: null,
          logoUrl: null,
          governorate: 'Giza',
          city: 'Dokki',
          isVerified: false,
          verifiedUntil: null,
          owner: { phone: '+201100000001' },
          subscriptions: [{ id: 'active-paid-plan' }],
        },
      ]);
    const prisma = {
      supplier: {
        findMany,
        count: jest.fn().mockResolvedValue(3),
      },
    } as unknown as PrismaService;
    const service = new CatalogService(prisma);

    const result = await service.listSuppliers(new PaginationQueryDto());

    expect(result.data).toMatchObject([
      { id: 'verified-supplier', isVerified: true, phone: '+201100245154' },
      {
        id: 'unverified-supplier',
        isVerified: false,
        phone: null,
        city: null,
        governorate: null,
      },
      {
        id: 'paid-supplier',
        isVerified: false,
        phone: null,
        city: 'Dokki',
        governorate: 'Giza',
      },
    ]);
    expect(result.data[0]).not.toHaveProperty('owner');
    const subscriptionSelection =
      findMany.mock.calls[0][0].select?.subscriptions;
    expect(subscriptionSelection).not.toBe(true);
    if (
      typeof subscriptionSelection !== 'object' ||
      subscriptionSelection === null
    ) {
      throw new Error('Supplier subscription eligibility was not selected');
    }
    const subscriptionWhere = subscriptionSelection.where;
    expect(subscriptionWhere?.status).toBe('ACTIVE');
    const startsAt = subscriptionWhere?.startsAt;
    if (
      typeof startsAt !== 'object' ||
      startsAt === null ||
      !('lte' in startsAt)
    ) {
      throw new Error('Supplier subscription start date was not filtered');
    }
    expect(startsAt.lte).toBeInstanceOf(Date);
    expect(subscriptionWhere?.OR).toHaveLength(2);
    expect(subscriptionWhere?.request).toEqual({
      is: { priceAtRequest: { gt: 0 } },
    });
  });

  it('includes the average of visible product reviews in public listings', async () => {
    const findMany = jest
      .fn<Promise<unknown[]>, [Prisma.ProductFindManyArgs]>()
      .mockResolvedValue([
        {
          id: 'product-1',
          slug: 'reviewed-product',
          price: new Prisma.Decimal('120'),
          images: [],
        },
      ]);
    const groupBy = jest
      .fn<Promise<unknown[]>, [Prisma.ProductReviewGroupByArgs]>()
      .mockResolvedValue([
        {
          productId: 'product-1',
          _avg: { rating: 4.5 },
          _count: { _all: 2 },
        },
      ]);
    const prisma = {
      product: { findMany, count: jest.fn().mockResolvedValue(1) },
      productReview: { groupBy },
    } as unknown as PrismaService;
    const service = new CatalogService(prisma);

    const result = await service.listProducts(new ProductQueryDto());

    expect(result.data).toMatchObject([
      { slug: 'reviewed-product', rating: 4.5, reviewCount: 2 },
    ]);
    const groupByArgs = groupBy.mock.calls[0][0];
    expect(groupByArgs.by).toEqual(['productId']);
    expect(groupByArgs.where?.status).toBe('VISIBLE');
  });

  it('places sponsored products before regular products in a rotating order', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        slug: 'regular',
        price: new Prisma.Decimal('300'),
        images: [],
      },
      {
        slug: 'sponsored-a',
        price: new Prisma.Decimal('100'),
        images: [],
        promotions: [
          {
            startsAt: new Date(Date.now() - 60_000),
            endsAt: new Date(Date.now() + 60_000),
          },
        ],
      },
      {
        slug: 'sponsored-b',
        price: new Prisma.Decimal('200'),
        images: [],
        promotions: [
          {
            startsAt: new Date(Date.now() - 60_000),
            endsAt: new Date(Date.now() + 60_000),
          },
        ],
      },
    ]);
    const prisma = {
      product: { findMany, count: jest.fn().mockResolvedValue(3) },
    } as unknown as PrismaService;
    const service = new CatalogService(prisma);

    const result = await service.listProducts(new ProductQueryDto());

    expect(result.data.map((product) => product.slug)).toEqual([
      expect.stringMatching(/^sponsored-/),
      expect.stringMatching(/^sponsored-/),
      'regular',
    ]);
  });

  it('rejects inverted price ranges before querying the database', async () => {
    const findMany = jest.fn();
    const prisma = {
      product: {
        findMany,
        count: jest.fn(),
      },
    } as unknown as PrismaService;
    const service = new CatalogService(prisma);
    const query = Object.assign(new ProductQueryDto(), {
      page: 1,
      pageSize: 20,
      minPrice: 200,
      maxPrice: 100,
    });

    await expect(service.listProducts(query)).rejects.toThrow(
      BadRequestException,
    );
    expect(findMany).not.toHaveBeenCalled();
  });
});
