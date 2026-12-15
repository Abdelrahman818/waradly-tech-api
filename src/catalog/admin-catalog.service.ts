import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  BrandStatus,
  ProductStatus,
  Prisma,
  SupplierStatus,
  SupplierSubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import {
  AdminProductModerationAction,
  AdminProductsQueryDto,
  ModerateAdminProductDto,
} from './dto/admin-product-moderation.dto';
import {
  CreateAdminBrandDto,
  CreateAdminCategoryDto,
  UpdateAdminBrandDto,
  UpdateAdminCategoryDto,
} from './dto/admin-catalog.dto';

const categoryInclude = {
  parent: {
    select: { id: true, nameEn: true, nameAr: true, slug: true },
  },
  _count: {
    select: {
      products: true,
      specificationFields: true,
      children: true,
    },
  },
} satisfies Prisma.CategoryInclude;

const brandInclude = {
  _count: { select: { products: true, acceptedSuggestions: true } },
} satisfies Prisma.BrandInclude;

const adminProductInclude = {
  category: {
    select: { id: true, nameEn: true, nameAr: true, slug: true },
  },
  brand: {
    select: { id: true, nameEn: true, nameAr: true, slug: true, status: true },
  },
  supplier: {
    select: {
      id: true,
      businessName: true,
      username: true,
      status: true,
      owner: {
        select: { id: true, fullName: true, email: true, status: true },
      },
    },
  },
  images: {
    select: {
      id: true,
      secureUrl: true,
      altTextEn: true,
      altTextAr: true,
      sortOrder: true,
      isPrimary: true,
    },
    orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
  },
} satisfies Prisma.ProductInclude;

@Injectable()
export class AdminCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories(query: PaginationQueryDto) {
    const where: Prisma.CategoryWhereInput = {};
    const [items, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        include: categoryInclude,
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.category.count({ where }),
    ]);
    return this.paginated('Admin categories retrieved', items, query, total);
  }

  async getCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      include: {
        ...categoryInclude,
        children: {
          select: { id: true, nameEn: true, nameAr: true, slug: true },
          orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        },
      },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return this.response('Admin category retrieved', category);
  }

  async createCategory(input: CreateAdminCategoryDto) {
    if (input.parentId) {
      await this.assertParentChain(input.parentId);
    }
    try {
      const category = await this.prisma.category.create({
        data: this.categoryCreateData(input),
        include: categoryInclude,
      });
      return this.response('Category created', category);
    } catch (error) {
      this.throwForUniqueSlug(
        error,
        'A category with this slug already exists',
      );
      throw error;
    }
  }

  async updateCategory(categoryId: string, input: UpdateAdminCategoryDto) {
    const current = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, parentId: true },
    });
    if (!current) {
      throw new NotFoundException('Category not found');
    }
    if (input.parentId !== undefined && input.parentId !== null) {
      await this.assertParentChain(input.parentId, current.id);
    }
    try {
      const category = await this.prisma.category.update({
        where: { id: categoryId },
        data: this.categoryData(input),
        include: categoryInclude,
      });
      return this.response('Category updated', category);
    } catch (error) {
      this.throwForUniqueSlug(
        error,
        'A category with this slug already exists',
      );
      throw error;
    }
  }

  async deleteCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      include: {
        _count: {
          select: {
            products: true,
            specificationFields: true,
            children: true,
          },
        },
      },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    if (
      category._count.products > 0 ||
      category._count.specificationFields > 0 ||
      category._count.children > 0
    ) {
      throw new ConflictException(
        'Categories with products, specification fields, or child categories cannot be deleted',
      );
    }
    try {
      await this.prisma.category.delete({ where: { id: categoryId } });
      return this.response('Category deleted', { id: categoryId });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Category usage changed and it can no longer be deleted',
        );
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Category not found');
      }
      throw error;
    }
  }

  async listBrands(query: PaginationQueryDto) {
    const where: Prisma.BrandWhereInput = {};
    const [items, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        include: brandInclude,
        orderBy: [{ nameEn: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.brand.count({ where }),
    ]);
    return this.paginated('Admin brands retrieved', items, query, total);
  }

  async getBrand(brandId: string) {
    const brand = await this.prisma.brand.findUnique({
      where: { id: brandId },
      include: brandInclude,
    });
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }
    return this.response('Admin brand retrieved', brand);
  }

  async createBrand(input: CreateAdminBrandDto) {
    try {
      const brand = await this.prisma.brand.create({
        data: this.brandCreateData(input),
        include: brandInclude,
      });
      return this.response('Brand created', brand);
    } catch (error) {
      this.throwForUniqueSlug(error, 'A brand with this slug already exists');
      throw error;
    }
  }

  async updateBrand(brandId: string, input: UpdateAdminBrandDto) {
    try {
      const brand = await this.prisma.brand.update({
        where: { id: brandId },
        data: this.brandData(input),
        include: brandInclude,
      });
      return this.response('Brand updated', brand);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Brand not found');
      }
      this.throwForUniqueSlug(error, 'A brand with this slug already exists');
      throw error;
    }
  }

  async deleteBrand(brandId: string) {
    const brand = await this.prisma.brand.findUnique({
      where: { id: brandId },
      include: {
        _count: { select: { products: true, acceptedSuggestions: true } },
      },
    });
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }
    if (brand._count.products > 0 || brand._count.acceptedSuggestions > 0) {
      throw new ConflictException(
        'Brands assigned to products or approved suggestions cannot be deleted',
      );
    }
    try {
      await this.prisma.brand.delete({ where: { id: brandId } });
      return this.response('Brand deleted', { id: brandId });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Brand usage changed and it can no longer be deleted',
        );
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Brand not found');
      }
      throw error;
    }
  }

  async listProducts(query: AdminProductsQueryDto) {
    const where: Prisma.ProductWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(query.search
        ? {
            OR: [
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { nameAr: { contains: query.search, mode: 'insensitive' } },
              { modelNumber: { contains: query.search, mode: 'insensitive' } },
              {
                supplier: {
                  is: {
                    businessName: {
                      contains: query.search,
                      mode: 'insensitive',
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };
    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: adminProductInclude,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return this.paginated(
      'Admin products retrieved',
      products.map((product) => this.serializeAdminProduct(product)),
      query,
      total,
    );
  }

  async getProduct(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: adminProductInclude,
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return this.response(
      'Admin product retrieved',
      this.serializeAdminProduct(product),
    );
  }

  async moderateProduct(productId: string, input: ModerateAdminProductDto) {
    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.product.findUnique({
        where: { id: productId },
        select: { id: true, supplierId: true, status: true },
      });
      if (!current) {
        throw new NotFoundException('Product not found');
      }

      let nextStatus: ProductStatus;
      switch (input.action) {
        case AdminProductModerationAction.HIDE:
          if (current.status !== ProductStatus.PUBLISHED) {
            throw new ConflictException(
              'Only published products can be hidden by moderation',
            );
          }
          nextStatus = ProductStatus.HIDDEN;
          break;
        case AdminProductModerationAction.RESTORE:
          if (current.status !== ProductStatus.HIDDEN) {
            throw new ConflictException('Only hidden products can be restored');
          }
          await this.assertProductCanBePublished(
            transaction,
            current.supplierId,
            current.id,
          );
          nextStatus = ProductStatus.PUBLISHED;
          break;
        case AdminProductModerationAction.REMOVE:
          if (current.status === ProductStatus.REMOVED) {
            const alreadyRemoved = await transaction.product.findUnique({
              where: { id: productId },
              include: adminProductInclude,
            });
            if (!alreadyRemoved) {
              throw new NotFoundException('Product not found');
            }
            return this.response(
              'Product already removed',
              this.serializeAdminProduct(alreadyRemoved),
            );
          }
          nextStatus = ProductStatus.REMOVED;
          break;
      }

      const changed = await transaction.product.updateMany({
        where: { id: productId, status: current.status },
        data: { status: nextStatus },
      });
      if (changed.count !== 1) {
        throw new ConflictException(
          'Product status changed; reload before retrying moderation',
        );
      }
      const product = await transaction.product.findUnique({
        where: { id: productId },
        include: adminProductInclude,
      });
      if (!product) {
        throw new NotFoundException('Product not found');
      }
      return this.response(
        'Product moderation applied',
        this.serializeAdminProduct(product),
      );
    });
  }

  private async assertProductCanBePublished(
    transaction: Prisma.TransactionClient,
    supplierId: string,
    productId: string,
  ): Promise<void> {
    await transaction.$queryRaw`
      SELECT "id" FROM "suppliers" WHERE "id" = ${supplierId}::uuid FOR UPDATE
    `;
    const supplier = await transaction.supplier.findUnique({
      where: { id: supplierId },
      select: {
        status: true,
        owner: { select: { status: true, deletedAt: true } },
      },
    });
    if (
      !supplier ||
      supplier.status !== SupplierStatus.APPROVED ||
      supplier.owner.status !== AccountStatus.ACTIVE ||
      supplier.owner.deletedAt
    ) {
      throw new ForbiddenException(
        'Only active approved suppliers can have published products',
      );
    }
    const now = new Date();
    const subscription = await transaction.supplierSubscription.findFirst({
      where: {
        supplierId,
        status: SupplierSubscriptionStatus.ACTIVE,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { productLimit: true },
      orderBy: { endsAt: 'desc' },
    });
    if (!subscription) {
      throw new ForbiddenException(
        'An active supplier plan is required to restore products',
      );
    }
    if (subscription.productLimit !== null) {
      const publishedCount = await transaction.product.count({
        where: {
          supplierId,
          status: ProductStatus.PUBLISHED,
          id: { not: productId },
        },
      });
      if (publishedCount >= subscription.productLimit) {
        throw new ForbiddenException(
          'The active supplier plan product limit has been reached',
        );
      }
    }
  }

  private serializeAdminProduct<T extends { price: Prisma.Decimal }>(
    product: T,
  ) {
    return { ...product, price: product.price.toNumber() };
  }

  private async assertParentChain(
    parentId: string,
    categoryId?: string,
  ): Promise<void> {
    const visited = new Set<string>();
    let currentId: string | null = parentId;
    while (currentId) {
      if (currentId === categoryId) {
        throw new ConflictException(
          'A category cannot be moved under itself or one of its descendants',
        );
      }
      if (visited.has(currentId)) {
        throw new ConflictException(
          'The existing category hierarchy is cyclic',
        );
      }
      visited.add(currentId);
      const current: { parentId: string | null } | null =
        await this.prisma.category.findUnique({
          where: { id: currentId },
          select: { parentId: true },
        });
      if (!current) {
        throw new NotFoundException('Parent category not found');
      }
      currentId = current.parentId;
    }
  }

  private categoryData(
    input: CreateAdminCategoryDto | UpdateAdminCategoryDto,
  ): Prisma.CategoryUpdateInput {
    return {
      ...(input.nameEn !== undefined ? { nameEn: input.nameEn.trim() } : {}),
      ...(input.nameAr !== undefined ? { nameAr: input.nameAr.trim() } : {}),
      ...(input.slug !== undefined ? { slug: input.slug.trim() } : {}),
      ...(input.parentId !== undefined
        ? {
            parent:
              input.parentId === null
                ? { disconnect: true }
                : { connect: { id: input.parentId } },
          }
        : {}),
      ...(input.descriptionEn !== undefined
        ? { descriptionEn: input.descriptionEn?.trim() || null }
        : {}),
      ...(input.descriptionAr !== undefined
        ? { descriptionAr: input.descriptionAr?.trim() || null }
        : {}),
      ...(input.imageUrl !== undefined
        ? { imageUrl: input.imageUrl || null }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    };
  }

  private categoryCreateData(
    input: CreateAdminCategoryDto,
  ): Prisma.CategoryCreateInput {
    return {
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
      slug: input.slug.trim(),
      ...(input.parentId
        ? { parent: { connect: { id: input.parentId } } }
        : {}),
      descriptionEn: input.descriptionEn?.trim() || null,
      descriptionAr: input.descriptionAr?.trim() || null,
      imageUrl: input.imageUrl || null,
      isActive: input.isActive,
      sortOrder: input.sortOrder,
    };
  }

  private brandData(
    input: CreateAdminBrandDto | UpdateAdminBrandDto,
  ): Prisma.BrandUpdateInput {
    return {
      ...(input.nameEn !== undefined ? { nameEn: input.nameEn.trim() } : {}),
      ...(input.nameAr !== undefined ? { nameAr: input.nameAr.trim() } : {}),
      ...(input.slug !== undefined ? { slug: input.slug.trim() } : {}),
      ...(input.logoUrl !== undefined
        ? { logoUrl: input.logoUrl || null }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    };
  }

  private brandCreateData(input: CreateAdminBrandDto): Prisma.BrandCreateInput {
    return {
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
      slug: input.slug.trim(),
      logoUrl: input.logoUrl || null,
      status: input.status ?? BrandStatus.APPROVED,
    };
  }

  private throwForUniqueSlug(error: unknown, message: string): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(message);
    }
  }

  private paginated<T>(
    message: string,
    data: T[],
    query: PaginationQueryDto,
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
