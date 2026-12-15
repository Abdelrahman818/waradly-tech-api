import {
  BadRequestException,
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
  SupplierProductImportStatus,
  SupplierStatus,
  SupplierSubscriptionStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { MediaPurpose } from '../media/dto/create-upload-signature.dto';
import {
  BulkImportSupplierProductsDto,
  CreateSupplierProductDto,
  UpdateProductVisibilityDto,
  UpdateSupplierProductDto,
} from './dto/supplier-product.dto';

const supplierProductInclude = {
  category: { select: { id: true, nameEn: true, nameAr: true, slug: true } },
  brand: { select: { id: true, nameEn: true, nameAr: true, slug: true } },
  images: {
    select: {
      id: true,
      assetId: true,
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
export class SupplierProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: PaginationQueryDto) {
    const supplier = await this.getApprovedSupplier(userId);
    const where: Prisma.ProductWhereInput = { supplierId: supplier.id };
    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: supplierProductInclude,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return this.response(
      'Supplier products retrieved',
      products.map((product) => this.serialize(product)),
      {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    );
  }

  async get(userId: string, productId: string) {
    const supplier = await this.getApprovedSupplier(userId);
    const product = await this.prisma.product.findFirst({
      where: { id: productId, supplierId: supplier.id },
      include: supplierProductInclude,
    });
    if (!product) {
      throw new NotFoundException('Supplier product not found');
    }

    return this.response('Supplier product retrieved', this.serialize(product));
  }

  async create(userId: string, input: CreateSupplierProductDto) {
    const supplier = await this.getApprovedSupplier(userId);
    await this.validateReferences(input.categoryId, input.brandId);
    await this.validateSpecifications(input.categoryId, input.specifications);
    const images = await this.getAvailableImages(userId, input.imageAssetIds);

    try {
      const product = await this.prisma.product.create({
        data: this.productCreateData(supplier.id, input, images),
        include: supplierProductInclude,
      });

      return this.response(
        'Supplier product created as a draft',
        this.serialize(product),
      );
    } catch (error) {
      this.throwForUniqueAsset(error);
      throw error;
    }
  }

  async importProducts(userId: string, input: BulkImportSupplierProductsDto) {
    const supplier = await this.getApprovedSupplier(userId);
    const now = new Date();
    const subscription = await this.prisma.supplierSubscription.findFirst({
      where: {
        supplierId: supplier.id,
        status: SupplierSubscriptionStatus.ACTIVE,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { supportsBulkImport: true },
      orderBy: { endsAt: 'desc' },
    });
    if (!subscription?.supportsBulkImport) {
      throw new ForbiddenException(
        'An active supplier plan with bulk import enabled is required',
      );
    }

    const assetRows = new Map<string, number[]>();
    input.products.forEach((product, index) => {
      for (const assetId of product.imageAssetIds) {
        const rows = assetRows.get(assetId) ?? [];
        rows.push(index + 1);
        assetRows.set(assetId, rows);
      }
    });
    const duplicateAssetRows = new Set<number>();
    for (const rows of assetRows.values()) {
      if (rows.length > 1) {
        rows.forEach((row) => duplicateAssetRows.add(row));
      }
    }

    const failures: Array<{ rowNumber: number; error: string }> = [];
    const validRows: Array<{
      rowNumber: number;
      input: CreateSupplierProductDto;
      images: Array<{ id: string; publicId: string; secureUrl: string }>;
    }> = [];
    for (const [index, product] of input.products.entries()) {
      const rowNumber = index + 1;
      if (duplicateAssetRows.has(rowNumber)) {
        failures.push({
          rowNumber,
          error: 'Product images cannot be reused across import rows',
        });
        continue;
      }
      try {
        await this.validateReferences(product.categoryId, product.brandId);
        await this.validateSpecifications(
          product.categoryId,
          product.specifications,
        );
        const images = await this.getAvailableImages(
          userId,
          product.imageAssetIds,
        );
        validRows.push({ rowNumber, input: product, images });
      } catch (error) {
        if (
          error instanceof BadRequestException ||
          error instanceof ConflictException
        ) {
          failures.push({ rowNumber, error: error.message });
          continue;
        }
        throw error;
      }
    }

    const status =
      failures.length === 0
        ? SupplierProductImportStatus.COMPLETED
        : validRows.length === 0
          ? SupplierProductImportStatus.FAILED
          : SupplierProductImportStatus.PARTIAL;
    const importRecord = await this.prisma.$transaction(async (transaction) => {
      const importedProducts: Array<{
        rowNumber: number;
        status: string;
        productId: string;
      }> = [];
      for (const row of validRows) {
        const product = await transaction.product.create({
          data: this.productCreateData(supplier.id, row.input, row.images),
          select: { id: true },
        });
        importedProducts.push({
          rowNumber: row.rowNumber,
          status: 'IMPORTED',
          productId: product.id,
        });
      }
      const validationReport = [
        ...importedProducts,
        ...failures.map((failure) => ({
          rowNumber: failure.rowNumber,
          status: 'FAILED',
          error: failure.error,
        })),
      ].sort((left, right) => left.rowNumber - right.rowNumber);
      return transaction.supplierProductImport.create({
        data: {
          supplierId: supplier.id,
          requestedByUserId: userId,
          status,
          totalRows: input.products.length,
          importedRows: validRows.length,
          failedRows: failures.length,
          validationReport,
        },
      });
    });
    return this.response('Supplier product import completed', importRecord);
  }

  async getProductImport(userId: string, importId: string) {
    const importRecord = await this.prisma.supplierProductImport.findFirst({
      where: { id: importId, requestedByUserId: userId },
    });
    if (!importRecord) {
      throw new NotFoundException('Supplier product import not found');
    }
    return this.response('Supplier product import retrieved', importRecord);
  }

  async update(
    userId: string,
    productId: string,
    input: UpdateSupplierProductDto,
  ) {
    const supplier = await this.getApprovedSupplier(userId);
    const current = await this.prisma.product.findFirst({
      where: { id: productId, supplierId: supplier.id },
      select: {
        id: true,
        status: true,
        categoryId: true,
        specifications: true,
      },
    });
    if (!current || current.status === ProductStatus.REMOVED) {
      throw new NotFoundException('Supplier product not found');
    }

    if (input.categoryId || input.brandId) {
      await this.validateReferences(input.categoryId, input.brandId);
    }
    if (input.categoryId !== undefined || input.specifications !== undefined) {
      await this.validateSpecifications(
        input.categoryId ?? current.categoryId,
        input.specifications ?? current.specifications,
      );
    }
    const images =
      input.imageAssetIds === undefined
        ? undefined
        : await this.getAvailableImages(userId, input.imageAssetIds, productId);
    const data: Prisma.ProductUpdateInput = {
      ...(input.categoryId !== undefined
        ? { category: { connect: { id: input.categoryId } } }
        : {}),
      ...(input.brandId !== undefined
        ? input.brandId
          ? { brand: { connect: { id: input.brandId } } }
          : { brand: { disconnect: true } }
        : {}),
      ...(input.nameEn !== undefined
        ? { nameEn: input.nameEn.trim(), slug: this.createSlug(input.nameEn) }
        : {}),
      ...(input.nameAr !== undefined ? { nameAr: input.nameAr.trim() } : {}),
      ...(input.descriptionEn !== undefined
        ? { descriptionEn: input.descriptionEn.trim() }
        : {}),
      ...(input.descriptionAr !== undefined
        ? { descriptionAr: input.descriptionAr.trim() }
        : {}),
      ...(input.modelNumber !== undefined
        ? { modelNumber: input.modelNumber.trim() }
        : {}),
      ...(input.price !== undefined ? { price: input.price } : {}),
      ...(input.condition !== undefined ? { condition: input.condition } : {}),
      ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
      ...(input.warrantyProvider !== undefined
        ? { warrantyProvider: input.warrantyProvider.trim() || null }
        : {}),
      ...(input.warrantyDurationMonths !== undefined
        ? { warrantyDurationMonths: input.warrantyDurationMonths }
        : {}),
      ...(input.specifications !== undefined
        ? { specifications: input.specifications }
        : {}),
      ...(images !== undefined
        ? {
            images: {
              deleteMany: {},
              create: images.map((image, index) => ({
                assetId: image.id,
                publicId: image.publicId,
                secureUrl: image.secureUrl,
                sortOrder: index,
                isPrimary: index === 0,
              })),
            },
          }
        : {}),
    };

    try {
      const product = await this.prisma.product.update({
        where: { id: current.id },
        data,
        include: supplierProductInclude,
      });
      return this.response('Supplier product updated', this.serialize(product));
    } catch (error) {
      this.throwForUniqueAsset(error);
      throw error;
    }
  }

  async updateVisibility(
    userId: string,
    productId: string,
    input: UpdateProductVisibilityDto,
  ) {
    const supplier = await this.getApprovedSupplier(userId);
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "suppliers" WHERE "id" = ${supplier.id}::uuid FOR UPDATE
      `;
      const currentSupplier = await transaction.supplier.findUnique({
        where: { id: supplier.id },
        select: {
          status: true,
          owner: { select: { status: true, deletedAt: true } },
        },
      });
      if (
        !currentSupplier ||
        currentSupplier.status !== SupplierStatus.APPROVED ||
        currentSupplier.owner.status !== AccountStatus.ACTIVE ||
        currentSupplier.owner.deletedAt
      ) {
        throw new ForbiddenException(
          'An active approved supplier profile is required',
        );
      }

      const product = await transaction.product.findFirst({
        where: { id: productId, supplierId: supplier.id },
        select: { id: true, status: true },
      });
      if (!product || product.status === ProductStatus.REMOVED) {
        throw new NotFoundException('Supplier product not found');
      }

      if (input.visible) {
        const now = new Date();
        const subscription = await transaction.supplierSubscription.findFirst({
          where: {
            supplierId: supplier.id,
            status: SupplierSubscriptionStatus.ACTIVE,
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          },
          select: { productLimit: true },
          orderBy: { endsAt: 'desc' },
        });
        if (!subscription) {
          throw new ForbiddenException(
            'An active supplier plan is required to publish products',
          );
        }

        if (
          subscription.productLimit !== null &&
          product.status !== ProductStatus.PUBLISHED
        ) {
          const publishedCount = await transaction.product.count({
            where: {
              supplierId: supplier.id,
              status: ProductStatus.PUBLISHED,
            },
          });
          if (publishedCount >= subscription.productLimit) {
            throw new ForbiddenException(
              'The active supplier plan product limit has been reached',
            );
          }
        }
      }

      const nextStatus = input.visible
        ? ProductStatus.PUBLISHED
        : ProductStatus.HIDDEN;
      const updated = await transaction.product.updateMany({
        where: {
          id: product.id,
          supplierId: supplier.id,
          status: product.status,
        },
        data: { status: nextStatus },
      });
      if (updated.count !== 1) {
        throw new ConflictException(
          'Product status changed; reload before updating visibility',
        );
      }
      return this.response('Supplier product visibility updated', {
        id: product.id,
        status: nextStatus,
      });
    });
  }

  async remove(userId: string, productId: string) {
    const supplier = await this.getApprovedSupplier(userId);
    const product = await this.prisma.product.findFirst({
      where: { id: productId, supplierId: supplier.id },
      select: { id: true, status: true },
    });
    if (!product || product.status === ProductStatus.REMOVED) {
      throw new NotFoundException('Supplier product not found');
    }

    const updated = await this.prisma.product.update({
      where: { id: product.id },
      data: { status: ProductStatus.REMOVED },
      select: { id: true, status: true, updatedAt: true },
    });
    return this.response('Supplier product removed', updated);
  }

  private async getApprovedSupplier(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId, status: SupplierStatus.APPROVED },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Approved supplier profile not found');
    }
    return supplier;
  }

  private productCreateData(
    supplierId: string,
    input: CreateSupplierProductDto,
    images: Array<{ id: string; publicId: string; secureUrl: string }>,
  ): Prisma.ProductUncheckedCreateInput {
    return {
      supplierId,
      categoryId: input.categoryId,
      brandId: input.brandId ?? null,
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
      descriptionEn: input.descriptionEn.trim(),
      descriptionAr: input.descriptionAr.trim(),
      slug: this.createSlug(input.nameEn),
      modelNumber: input.modelNumber.trim(),
      price: input.price,
      condition: input.condition,
      quantity: input.quantity,
      warrantyProvider: input.warrantyProvider?.trim() || null,
      warrantyDurationMonths: input.warrantyDurationMonths ?? 0,
      specifications: input.specifications,
      status: ProductStatus.DRAFT,
      images: {
        create: images.map((image, index) => ({
          assetId: image.id,
          publicId: image.publicId,
          secureUrl: image.secureUrl,
          sortOrder: index,
          isPrimary: index === 0,
        })),
      },
    };
  }

  private async validateReferences(categoryId?: string, brandId?: string) {
    if (categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: categoryId, isActive: true },
        select: { id: true },
      });
      if (!category) {
        throw new BadRequestException('An active category is required');
      }
    }
    if (brandId) {
      const brand = await this.prisma.brand.findFirst({
        where: { id: brandId, status: BrandStatus.APPROVED },
        select: { id: true },
      });
      if (!brand) {
        throw new BadRequestException('An approved brand is required');
      }
    }
  }

  private async validateSpecifications(
    categoryId: string,
    specifications: unknown,
  ) {
    if (
      typeof specifications !== 'object' ||
      specifications === null ||
      Array.isArray(specifications)
    ) {
      throw new BadRequestException('Specifications must be an object');
    }
    const specificationValues = specifications as Record<string, unknown>;
    const fields = await this.prisma.categorySpecificationField.findMany({
      where: { categoryId },
      select: { key: true, type: true, isRequired: true, options: true },
    });
    const suppliedKeys = Object.keys(specificationValues);
    const knownKeys = new Set(fields.map((field) => field.key));
    const unknownKeys = suppliedKeys.filter((key) => !knownKeys.has(key));
    if (unknownKeys.length > 0) {
      throw new BadRequestException(
        `Unknown specification fields: ${unknownKeys.join(', ')}`,
      );
    }

    for (const field of fields) {
      const value = specificationValues[field.key];
      if (value === undefined || value === null || value === '') {
        if (field.isRequired) {
          throw new BadRequestException(
            `Specification "${field.key}" is required`,
          );
        }
        continue;
      }

      const valid =
        (field.type === 'TEXT' && typeof value === 'string') ||
        (field.type === 'NUMBER' &&
          typeof value === 'number' &&
          Number.isFinite(value)) ||
        (field.type === 'BOOLEAN' && typeof value === 'boolean') ||
        (field.type === 'SELECT' &&
          typeof value === 'string' &&
          field.options.includes(value));
      if (!valid) {
        throw new BadRequestException(
          `Specification "${field.key}" has an invalid value`,
        );
      }
    }
  }

  private async getAvailableImages(
    userId: string,
    assetIds: string[],
    productId?: string,
  ) {
    if (assetIds.length < 1 || assetIds.length > 5) {
      throw new BadRequestException('Provide between one and five images');
    }
    const assets = await this.prisma.mediaAsset.findMany({
      where: {
        id: { in: assetIds },
        ownerUserId: userId,
        purpose: MediaPurpose.PRODUCT_IMAGE,
      },
      select: {
        id: true,
        publicId: true,
        secureUrl: true,
        productImage: {
          select: { productId: true },
        },
      },
    });
    if (assets.length !== assetIds.length) {
      throw new BadRequestException(
        'Each product image must be an owned registered product image',
      );
    }
    if (
      assets.some(
        (asset) =>
          !asset.secureUrl ||
          (asset.productImage && asset.productImage.productId !== productId),
      )
    ) {
      throw new ConflictException(
        'A product image is private or already used by another product',
      );
    }
    const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
    return assetIds.map((id) => {
      const asset = assetsById.get(id);
      if (!asset || !asset.secureUrl) {
        throw new BadRequestException('A product image is unavailable');
      }
      return {
        id: asset.id,
        publicId: asset.publicId,
        secureUrl: asset.secureUrl,
      };
    });
  }

  private createSlug(name: string) {
    const stem = name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
    return `${stem || 'product'}-${randomUUID()}`;
  }

  private serialize<T extends { price: Prisma.Decimal }>(product: T) {
    return { ...product, price: product.price.toNumber() };
  }

  private throwForUniqueAsset(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'A product image has already been attached to another product',
      );
    }
  }

  private response<T>(message: string, data: T, meta: unknown = null) {
    return { success: true, message, data, meta };
  }
}
