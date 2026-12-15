import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  BrandStatus,
  ContentStatus,
  ProductStatus,
  Prisma,
  SupplierSubscriptionStatus,
  SupplierPromotionStatus,
  SupplierStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isUUID } from 'class-validator';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import { ProductQueryDto, ProductSort } from './dto/product-query.dto';

const publicProductInclude = {
  category: {
    select: {
      id: true,
      nameEn: true,
      nameAr: true,
      slug: true,
      imageUrl: true,
    },
  },
  brand: {
    select: {
      id: true,
      nameEn: true,
      nameAr: true,
      slug: true,
      logoUrl: true,
    },
  },
  supplier: {
    select: {
      id: true,
      businessName: true,
      username: true,
      isVerified: true,
      verifiedUntil: true,
      owner: { select: { phone: true } },
      logoUrl: true,
    },
  },
  images: {
    select: {
      secureUrl: true,
      altTextEn: true,
      altTextAr: true,
      sortOrder: true,
      isPrimary: true,
    },
    orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
  },
  promotions: {
    where: { status: SupplierPromotionStatus.ACTIVE },
    select: { startsAt: true, endsAt: true },
  },
} satisfies Prisma.ProductInclude;

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async getHomepage() {
    const [products, categories, brands] = await Promise.all([
      this.prisma.product.findMany({
        where: this.buildProductWhere(new ProductQueryDto()),
        include: publicProductInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: 8,
      }),
      this.prisma.category.findMany({
        where: { isActive: true },
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          imageUrl: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        take: 8,
      }),
      this.prisma.brand.findMany({
        where: { status: BrandStatus.APPROVED },
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          logoUrl: true,
        },
        orderBy: { nameEn: 'asc' },
        take: 8,
      }),
    ]);
    const ratings = await this.getProductRatings(products.map(({ id }) => id));

    return {
      success: true,
      message: 'Homepage content retrieved',
      data: {
        products: this.rotateSponsoredProducts(
          products.map((product) =>
            this.toPublicProduct(product, ratings.get(product.id)),
          ),
        ),
        categories,
        brands,
      },
      meta: null,
    };
  }

  async searchSuggestions(query: string) {
    const searchQuery = Object.assign(new ProductQueryDto(), { search: query });
    const [products, suppliers] = await Promise.all([
      this.prisma.product.findMany({
        where: this.buildProductWhere(searchQuery),
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          modelNumber: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: 8,
      }),
      this.prisma.supplier.findMany({
        where: {
          status: SupplierStatus.APPROVED,
          owner: { is: { status: AccountStatus.ACTIVE, deletedAt: null } },
          OR: [
            { businessName: { contains: query, mode: 'insensitive' } },
            { username: { contains: query, mode: 'insensitive' } },
          ],
        },
        select: {
          businessName: true,
          username: true,
          logoUrl: true,
          isVerified: true,
          verifiedUntil: true,
          owner: { select: { phone: true } },
        },
        orderBy: { businessName: 'asc' },
        take: 5,
      }),
    ]);

    return {
      success: true,
      message: 'Search suggestions retrieved',
      data: {
        products,
        suppliers: suppliers.map((supplier) => this.toPublicSupplier(supplier)),
      },
      meta: null,
    };
  }

  async listProducts(query: ProductQueryDto) {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException('minPrice must not exceed maxPrice');
    }

    const where = this.buildProductWhere(query);
    const skip = (query.page - 1) * query.pageSize;
    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: publicProductInclude,
        orderBy: this.getProductOrder(query.sort),
        skip,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    const ratings = await this.getProductRatings(products.map(({ id }) => id));

    return {
      success: true,
      message: 'Products retrieved',
      data: this.rotateSponsoredProducts(
        products.map((product) =>
          this.toPublicProduct(product, ratings.get(product.id)),
        ),
      ),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async getProduct(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        slug,
        status: ProductStatus.PUBLISHED,
        supplier: {
          is: {
            status: SupplierStatus.APPROVED,
            owner: {
              is: { status: AccountStatus.ACTIVE, deletedAt: null },
            },
          },
        },
        category: { is: { isActive: true } },
        OR: [
          { brandId: null },
          { brand: { is: { status: BrandStatus.APPROVED } } },
        ],
      },
      include: publicProductInclude,
    });

    if (!product) {
      return null;
    }
    const ratings = await this.getProductRatings([product.id]);
    return this.toPublicProduct(product, ratings.get(product.id));
  }

  async listCategories(query: PaginationQueryDto) {
    const where: Prisma.CategoryWhereInput = { isActive: true };
    const [categories, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          descriptionEn: true,
          descriptionAr: true,
          imageUrl: true,
          parent: {
            select: { id: true, nameEn: true, nameAr: true, slug: true },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.category.count({ where }),
    ]);

    return {
      success: true,
      message: 'Categories retrieved',
      data: categories,
      meta: this.getPaginationMeta(query, total),
    };
  }

  async getCategory(slug: string, query: PaginationQueryDto) {
    const category = await this.prisma.category.findFirst({
      where: { slug, isActive: true },
      select: {
        id: true,
        nameEn: true,
        nameAr: true,
        slug: true,
        descriptionEn: true,
        descriptionAr: true,
        imageUrl: true,
        parent: {
          select: { id: true, nameEn: true, nameAr: true, slug: true },
        },
      },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    const products = await this.listProducts(
      Object.assign(new ProductQueryDto(), query, { category: slug }),
    );
    return {
      success: true,
      message: 'Category retrieved',
      data: { ...category, products: products.data },
      meta: products.meta,
    };
  }

  async listBrands(query: PaginationQueryDto) {
    const where: Prisma.BrandWhereInput = { status: BrandStatus.APPROVED };
    const [brands, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          slug: true,
          logoUrl: true,
        },
        orderBy: [{ nameEn: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.brand.count({ where }),
    ]);

    return {
      success: true,
      message: 'Brands retrieved',
      data: brands,
      meta: this.getPaginationMeta(query, total),
    };
  }

  async getBrand(slug: string, query: PaginationQueryDto) {
    const brand = await this.prisma.brand.findFirst({
      where: { slug, status: BrandStatus.APPROVED },
      select: {
        id: true,
        nameEn: true,
        nameAr: true,
        slug: true,
        logoUrl: true,
      },
    });
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }

    const products = await this.listProducts(
      Object.assign(new ProductQueryDto(), query, { brand: slug }),
    );
    return {
      success: true,
      message: 'Brand retrieved',
      data: { ...brand, products: products.data },
      meta: products.meta,
    };
  }

  async listSuppliers(query: PaginationQueryDto) {
    const where: Prisma.SupplierWhereInput = {
      status: SupplierStatus.APPROVED,
      owner: {
        is: { status: AccountStatus.ACTIVE, deletedAt: null },
      },
    };
    const now = new Date();
    const [suppliers, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        select: {
          id: true,
          businessName: true,
          username: true,
          description: true,
          logoUrl: true,
          governorate: true,
          city: true,
          isVerified: true,
          verifiedUntil: true,
          owner: { select: { phone: true } },
          subscriptions: {
            where: {
              status: SupplierSubscriptionStatus.ACTIVE,
              startsAt: { lte: now },
              OR: [{ endsAt: null }, { endsAt: { gt: now } }],
              request: { is: { priceAtRequest: { gt: 0 } } },
            },
            select: { id: true },
            take: 1,
          },
        },
        orderBy: [{ businessName: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return {
      success: true,
      message: 'Suppliers retrieved',
      data: suppliers.map((supplier) => this.toPublicSupplier(supplier)),
      meta: this.getPaginationMeta(query, total),
    };
  }

  async getSupplier(username: string) {
    const now = new Date();
    const supplier = await this.prisma.supplier.findFirst({
      where: {
        username,
        status: SupplierStatus.APPROVED,
        owner: {
          is: { status: AccountStatus.ACTIVE, deletedAt: null },
        },
      },
      select: {
        id: true,
        businessName: true,
        username: true,
        description: true,
        logoUrl: true,
        governorate: true,
        city: true,
        isVerified: true,
        verifiedUntil: true,
        owner: { select: { phone: true } },
        subscriptions: {
          where: {
            status: SupplierSubscriptionStatus.ACTIVE,
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gt: now } }],
            request: { is: { priceAtRequest: { gt: 0 } } },
          },
          select: { id: true },
          take: 1,
        },
      },
    });
    return supplier ? this.toPublicSupplier(supplier) : null;
  }

  async listSupplierProducts(username: string, query: PaginationQueryDto) {
    const supplier = await this.getSupplier(username);
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    return this.listProducts(
      Object.assign(new ProductQueryDto(), query, { supplier: username }),
    );
  }

  async compareProducts(idsParameter: string) {
    const ids = idsParameter
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    if (
      ids.length < 2 ||
      ids.length > 3 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !isUUID(id))
    ) {
      throw new BadRequestException(
        'Provide two or three unique product UUIDs',
      );
    }

    const products = await this.prisma.product.findMany({
      where: {
        id: { in: ids },
        ...this.buildProductWhere(new ProductQueryDto()),
      },
      include: publicProductInclude,
    });
    if (products.length !== ids.length) {
      throw new NotFoundException('One or more products are unavailable');
    }

    if (new Set(products.map((product) => product.categoryId)).size !== 1) {
      throw new BadRequestException(
        'Compared products must belong to the same category',
      );
    }

    const productsById = new Map(
      products.map((product) => [product.id, product]),
    );
    const ratings = await this.getProductRatings(products.map(({ id }) => id));
    const orderedProducts = ids.map((id) => {
      const product = productsById.get(id);
      if (!product) {
        throw new NotFoundException('One or more products are unavailable');
      }

      return product;
    });
    return {
      success: true,
      message: 'Products compared',
      data: orderedProducts.map((product) =>
        this.toPublicProduct(product, ratings.get(product.id)),
      ),
      meta: null,
    };
  }

  private buildProductWhere(query: ProductQueryDto): Prisma.ProductWhereInput {
    const where: Prisma.ProductWhereInput = {
      status: ProductStatus.PUBLISHED,
      supplier: {
        is: {
          status: SupplierStatus.APPROVED,
          owner: { is: { status: AccountStatus.ACTIVE, deletedAt: null } },
        },
      },
      category: { is: { isActive: true } },
      OR: [
        { brandId: null },
        { brand: { is: { status: BrandStatus.APPROVED } } },
      ],
    };

    if (query.category) {
      where.category = {
        is: { slug: query.category, isActive: true },
      };
    }

    if (query.brand) {
      where.brand = {
        is: { slug: query.brand, status: BrandStatus.APPROVED },
      };
    }

    if (query.supplier) {
      where.supplier = {
        is: {
          username: query.supplier,
          status: SupplierStatus.APPROVED,
          owner: { is: { status: AccountStatus.ACTIVE, deletedAt: null } },
        },
      };
    }

    if (query.condition) {
      where.condition = query.condition;
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.price = {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      };
    }

    if (query.search) {
      where.AND = [
        {
          OR: [
            { nameEn: { contains: query.search, mode: 'insensitive' } },
            { nameAr: { contains: query.search, mode: 'insensitive' } },
            { descriptionEn: { contains: query.search, mode: 'insensitive' } },
            { descriptionAr: { contains: query.search, mode: 'insensitive' } },
            { modelNumber: { contains: query.search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    return where;
  }

  private getProductOrder(
    sort: ProductSort,
  ): Prisma.ProductOrderByWithRelationInput[] {
    switch (sort) {
      case ProductSort.PRICE_ASC:
        return [{ price: 'asc' }, { id: 'asc' }];
      case ProductSort.PRICE_DESC:
        return [{ price: 'desc' }, { id: 'asc' }];
      case ProductSort.NAME:
        return [{ nameEn: 'asc' }, { id: 'asc' }];
      case ProductSort.NEWEST:
      default:
        return [{ createdAt: 'desc' }, { id: 'asc' }];
    }
  }

  private getPaginationMeta(query: PaginationQueryDto, total: number) {
    return {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  private async getProductRatings(productIds: string[]) {
    const validProductIds = productIds.filter(
      (productId): productId is string => typeof productId === 'string',
    );
    if (validProductIds.length === 0) {
      return new Map<string, { rating: number | null; reviewCount: number }>();
    }

    const summaries = await this.prisma.productReview.groupBy({
      by: ['productId'],
      where: {
        productId: { in: validProductIds },
        status: ContentStatus.VISIBLE,
      },
      _avg: { rating: true },
      _count: { _all: true },
    });

    return new Map(
      summaries.map((summary) => [
        summary.productId,
        {
          rating: summary._avg.rating,
          reviewCount: summary._count._all,
        },
      ]),
    );
  }

  private rotateSponsoredProducts<
    T extends { slug: string; isSponsored?: boolean },
  >(products: T[]): T[] {
    const sponsored = products.filter((product) => product.isSponsored);
    if (sponsored.length < 2) {
      return products;
    }

    const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));
    const ranked = [...sponsored].sort((left, right) => {
      const leftRank = this.rotationRank(left.slug, hourBucket);
      const rightRank = this.rotationRank(right.slug, hourBucket);
      return leftRank - rightRank || left.slug.localeCompare(right.slug);
    });
    const offset = hourBucket % ranked.length;
    const rotated = [...ranked.slice(offset), ...ranked.slice(0, offset)];
    const sponsoredIds = new Set(sponsored.map((product) => product.slug));
    const regular = products.filter(
      (product) => !sponsoredIds.has(product.slug),
    );
    return [...rotated, ...regular];
  }

  private rotationRank(slug: string, bucket: number) {
    let hash = bucket >>> 0;
    for (let index = 0; index < slug.length; index += 1) {
      hash = Math.imul(hash ^ slug.charCodeAt(index), 16_093) >>> 0;
    }
    return hash;
  }

  private toPublicProduct<
    T extends {
      price: Prisma.Decimal;
      images: Array<{
        secureUrl: string;
        altTextEn: string | null;
        altTextAr: string | null;
        sortOrder: number;
        isPrimary: boolean;
      }>;
      promotions?: Array<{
        startsAt: Date | null;
        endsAt: Date | null;
      }>;
      supplier?: {
        isVerified: boolean;
        verifiedUntil: Date | null;
      };
    },
  >(
    product: T,
    ratingSummary?: { rating: number | null; reviewCount: number },
  ) {
    const { promotions, supplier, ...data } = product;
    const now = new Date();
    return {
      ...data,
      ...(supplier ? { supplier: this.toPublicSupplier(supplier) } : {}),
      rating: ratingSummary?.rating ?? null,
      reviewCount: ratingSummary?.reviewCount ?? 0,
      price: product.price.toNumber(),
      imageUrl: product.images[0]?.secureUrl ?? null,
      isSponsored:
        promotions?.some(
          (promotion) =>
            promotion.startsAt !== null &&
            promotion.endsAt !== null &&
            promotion.startsAt <= now &&
            promotion.endsAt > now,
        ) ?? false,
    };
  }

  private toPublicSupplier<
    T extends {
      isVerified: boolean;
      verifiedUntil: Date | null;
      owner?: { phone: string | null };
      subscriptions?: Array<{ id: string }>;
    },
  >(supplier: T) {
    const { verifiedUntil, owner, subscriptions, ...data } = supplier;
    const isVerified =
      supplier.isVerified &&
      verifiedUntil !== null &&
      verifiedUntil > new Date();
    const hasPaidPlan = (subscriptions?.length ?? 0) > 0;
    return {
      ...data,
      isVerified,
      phone: isVerified ? (owner?.phone ?? null) : null,
      ...(hasPaidPlan || isVerified ? {} : { governorate: null, city: null }),
    };
  }
}
