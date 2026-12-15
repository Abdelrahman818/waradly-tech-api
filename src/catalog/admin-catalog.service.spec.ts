import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  BrandStatus,
  Prisma,
  ProductStatus,
  SupplierStatus,
  SupplierSubscriptionStatus,
  AccountStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminCatalogService } from './admin-catalog.service';
import {
  CreateAdminBrandDto,
  CreateAdminCategoryDto,
} from './dto/admin-catalog.dto';
import { AdminProductModerationAction } from './dto/admin-product-moderation.dto';

describe('AdminCatalogService', () => {
  it('creates categories with normalized values and default visibility', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'category-id' });
    const prisma = {
      category: { create },
    } as unknown as PrismaService;
    const service = new AdminCatalogService(prisma);
    const input = Object.assign(new CreateAdminCategoryDto(), {
      nameEn: '  Networking ',
      nameAr: ' شبكات ',
      slug: 'networking',
    });

    await service.createCategory(input);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          nameEn: 'Networking',
          nameAr: 'شبكات',
          slug: 'networking',
          descriptionEn: null,
          descriptionAr: null,
          imageUrl: null,
          isActive: true,
          sortOrder: 0,
        },
      }),
    );
  });

  it('rejects category deletion while products depend on it', async () => {
    const deleteCategory = jest.fn();
    const prisma = {
      category: {
        findUnique: jest.fn().mockResolvedValue({
          _count: { products: 1, specificationFields: 0, children: 0 },
        }),
        delete: deleteCategory,
      },
    } as unknown as PrismaService;
    const service = new AdminCatalogService(prisma);

    await expect(service.deleteCategory('category-id')).rejects.toThrow(
      ConflictException,
    );
    expect(deleteCategory).not.toHaveBeenCalled();
  });

  it('prevents moving a category under one of its descendants', async () => {
    const update = jest.fn();
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce({ id: 'category-id', parentId: null })
      .mockResolvedValueOnce({ parentId: 'category-id' });
    const prisma = {
      category: { findUnique, update },
    } as unknown as PrismaService;
    const service = new AdminCatalogService(prisma);

    await expect(
      service.updateCategory('category-id', { parentId: 'descendant-id' }),
    ).rejects.toThrow(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });

  it('creates Admin-managed brands as approved by default', async () => {
    const create = jest
      .fn<Promise<unknown>, [Prisma.BrandCreateArgs]>()
      .mockResolvedValue({ id: 'brand-id' });
    const prisma = {
      brand: { create },
    } as unknown as PrismaService;
    const service = new AdminCatalogService(prisma);
    const input = Object.assign(new CreateAdminBrandDto(), {
      nameEn: 'Acme',
      nameAr: 'أكمي',
      slug: 'acme',
    });

    await service.createBrand(input);

    expect(create.mock.calls[0][0].data).toMatchObject({
      status: BrandStatus.APPROVED,
    });
  });

  it('refuses to restore a hidden product beyond the supplier plan limit', async () => {
    const updateMany = jest.fn();
    const subscriptionFindFirst = jest
      .fn<
        Promise<{ productLimit: number | null } | null>,
        [Prisma.SupplierSubscriptionFindFirstArgs]
      >()
      .mockResolvedValue({ productLimit: 1 });
    const transaction = {
      product: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'product-id',
          supplierId: 'supplier-id',
          status: ProductStatus.HIDDEN,
        }),
        count: jest.fn().mockResolvedValue(1),
        updateMany,
      },
      supplier: {
        findUnique: jest.fn().mockResolvedValue({
          status: SupplierStatus.APPROVED,
          owner: { status: AccountStatus.ACTIVE, deletedAt: null },
        }),
      },
      supplierSubscription: {
        findFirst: subscriptionFindFirst,
      },
      $queryRaw: jest.fn(),
    };
    const prisma = {
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new AdminCatalogService(prisma);

    await expect(
      service.moderateProduct('product-id', {
        action: AdminProductModerationAction.RESTORE,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(updateMany).not.toHaveBeenCalled();
    expect(subscriptionFindFirst.mock.calls[0][0].where).toMatchObject({
      supplierId: 'supplier-id',
      status: SupplierSubscriptionStatus.ACTIVE,
    });
  });
});
