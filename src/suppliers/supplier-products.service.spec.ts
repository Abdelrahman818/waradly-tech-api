import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  AccountStatus,
  ProductCondition,
  ProductStatus,
  Prisma,
  SupplierProductImportStatus,
  SupplierStatus,
} from '@prisma/client';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierProductDto } from './dto/supplier-product.dto';
import { SupplierProductsService } from './supplier-products.service';

describe('SupplierProductsService', () => {
  it('does not expose products without an approved supplier profile', async () => {
    const productFindMany = jest.fn();
    const prisma = {
      supplier: { findFirst: jest.fn().mockResolvedValue(null) },
      product: { findMany: productFindMany },
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);

    await expect(
      service.list('user-id', new PaginationQueryDto()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(productFindMany).not.toHaveBeenCalled();
  });

  it('does not publish products without an active supplier plan', async () => {
    const productUpdate = jest.fn();
    const transaction = {
      $queryRaw: jest.fn(),
      supplier: {
        findUnique: jest.fn().mockResolvedValue({
          status: SupplierStatus.APPROVED,
          owner: { status: AccountStatus.ACTIVE, deletedAt: null },
        }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'product-id',
          status: ProductStatus.DRAFT,
        }),
        updateMany: productUpdate,
      },
      supplierSubscription: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'supplier-id',
          status: SupplierStatus.APPROVED,
        }),
      },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);

    await expect(
      service.updateVisibility('user-id', 'product-id', { visible: true }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(productUpdate).not.toHaveBeenCalled();
  });

  it('enforces the active subscription product limit', async () => {
    const productUpdate = jest.fn();
    const productCount = jest.fn().mockResolvedValue(1);
    const transaction = {
      $queryRaw: jest.fn(),
      supplier: {
        findUnique: jest.fn().mockResolvedValue({
          status: SupplierStatus.APPROVED,
          owner: { status: AccountStatus.ACTIVE, deletedAt: null },
        }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'product-id',
          status: ProductStatus.DRAFT,
        }),
        count: productCount,
        updateMany: productUpdate,
      },
      supplierSubscription: {
        findFirst: jest.fn().mockResolvedValue({ productLimit: 1 }),
      },
    };
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);

    await expect(
      service.updateVisibility('user-id', 'product-id', { visible: true }),
    ).rejects.toThrow('product limit has been reached');
    expect(productCount).toHaveBeenCalledWith({
      where: {
        supplierId: 'supplier-id',
        status: ProductStatus.PUBLISHED,
      },
    });
    expect(productUpdate).not.toHaveBeenCalled();
  });

  it('publishes hidden products when visibility is enabled', async () => {
    const productUpdate = jest.fn().mockResolvedValue({ count: 1 });
    const transaction = {
      $queryRaw: jest.fn(),
      supplier: {
        findUnique: jest.fn().mockResolvedValue({
          status: SupplierStatus.APPROVED,
          owner: { status: AccountStatus.ACTIVE, deletedAt: null },
        }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'product-id',
          status: ProductStatus.HIDDEN,
        }),
        count: jest.fn().mockResolvedValue(0),
        updateMany: productUpdate,
      },
      supplierSubscription: {
        findFirst: jest.fn().mockResolvedValue({ productLimit: 5 }),
      },
    };
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);

    await service.updateVisibility('user-id', 'product-id', { visible: true });

    expect(productUpdate).toHaveBeenCalledWith({
      where: {
        id: 'product-id',
        supplierId: 'supplier-id',
        status: ProductStatus.HIDDEN,
      },
      data: { status: ProductStatus.PUBLISHED },
    });
  });

  it('requires configured category specifications before creating a draft', async () => {
    const productCreate = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      category: {
        findFirst: jest.fn().mockResolvedValue({ id: 'category-id' }),
      },
      categorySpecificationField: {
        findMany: jest.fn().mockResolvedValue([
          {
            key: 'voltage',
            type: 'NUMBER',
            isRequired: true,
            options: [],
          },
        ]),
      },
      product: { create: productCreate },
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);

    await expect(
      service.create('user-id', {
        categoryId: '00000000-0000-4000-8000-000000000001',
        nameEn: 'Network switch',
        nameAr: 'Network switch',
        descriptionEn: 'Network switch',
        descriptionAr: 'Network switch',
        modelNumber: 'NS-1',
        price: 100,
        condition: ProductCondition.NEW,
        quantity: 1,
        specifications: {},
        imageAssetIds: ['00000000-0000-4000-8000-000000000002'],
      }),
    ).rejects.toThrow('Specification "voltage" is required');
    expect(productCreate).not.toHaveBeenCalled();
  });

  it('requires an active plan with bulk import enabled', async () => {
    const productCreate = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      supplierSubscription: {
        findFirst: jest.fn().mockResolvedValue({ supportsBulkImport: false }),
      },
      product: { create: productCreate },
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);

    await expect(
      service.importProducts('user-id', { products: [] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(productCreate).not.toHaveBeenCalled();
  });

  it('imports valid drafts transactionally and records row validation failures', async () => {
    const productCreate = jest.fn().mockResolvedValue({ id: 'product-id' });
    let importData: Prisma.SupplierProductImportCreateArgs['data'] | undefined;
    const importCreate = jest.fn(
      (args: Prisma.SupplierProductImportCreateArgs) => {
        importData = args.data;
        return Promise.resolve({
          id: 'import-id',
          status: SupplierProductImportStatus.PARTIAL,
          totalRows: 2,
          importedRows: 1,
          failedRows: 1,
        });
      },
    );
    const transaction = {
      product: { create: productCreate },
      supplierProductImport: { create: importCreate },
    };
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      supplierSubscription: {
        findFirst: jest.fn().mockResolvedValue({ supportsBulkImport: true }),
      },
      category: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: 'category-id' })
          .mockResolvedValueOnce(null),
      },
      categorySpecificationField: { findMany: jest.fn().mockResolvedValue([]) },
      mediaAsset: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'asset-id',
            publicId: 'products/asset',
            secureUrl: 'https://example.test/image.jpg',
            productImage: null,
          },
        ]),
      },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);
    const product = Object.assign(new CreateSupplierProductDto(), {
      categoryId: 'category-id',
      nameEn: 'Network switch',
      nameAr: 'مبدل شبكة',
      descriptionEn: 'Network switch',
      descriptionAr: 'مبدل شبكة',
      modelNumber: 'NS-1',
      price: 100,
      condition: ProductCondition.NEW,
      quantity: 1,
      specifications: {},
      imageAssetIds: ['asset-id'],
    });

    await service.importProducts('user-id', {
      products: [
        product,
        {
          ...product,
          categoryId: 'missing-category',
          imageAssetIds: ['other-asset-id'],
        },
      ],
    });

    expect(productCreate).toHaveBeenCalledTimes(1);
    expect(importData?.status).toBe(SupplierProductImportStatus.PARTIAL);
    expect(importData?.totalRows).toBe(2);
    expect(importData?.importedRows).toBe(1);
    expect(importData?.failedRows).toBe(1);
    expect(importData?.validationReport).toEqual([
      { rowNumber: 1, status: 'IMPORTED', productId: 'product-id' },
      {
        rowNumber: 2,
        status: 'FAILED',
        error: 'An active category is required',
      },
    ]);
  });

  it('only returns a bulk import report to its requesting supplier owner', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      supplierProductImport: { findFirst },
    } as unknown as PrismaService;
    const service = new SupplierProductsService(prisma);

    await expect(
      service.getProductImport('different-user-id', 'import-id'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'import-id', requestedByUserId: 'different-user-id' },
    });
  });
});
