import { ConflictException } from '@nestjs/common';
import {
  AccountStatus,
  BrandStatus,
  CartStatus,
  Prisma,
  ProductStatus,
  SupplierStatus,
} from '@prisma/client';
import { CartService } from '../cart/cart.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCheckoutDto, DeliveryAddressDto } from './dto/checkout.dto';
import { CheckoutsService } from './checkouts.service';

describe('CheckoutsService', () => {
  const cart = {
    id: '00000000-0000-4000-8000-000000000001',
    status: CartStatus.ACTIVE,
    items: [
      {
        id: '00000000-0000-4000-8000-000000000002',
        productId: '00000000-0000-4000-8000-000000000003',
        quantity: 2,
        observedUnitPrice: new Prisma.Decimal('100.00'),
        currency: 'EGP',
        product: {
          id: '00000000-0000-4000-8000-000000000003',
          supplierId: '00000000-0000-4000-8000-000000000004',
          slug: 'router',
          nameEn: 'Router',
          nameAr: 'جهاز توجيه',
          descriptionEn: 'A router',
          descriptionAr: 'جهاز توجيه',
          modelNumber: 'R-100',
          condition: 'NEW',
          specifications: { ports: 4 },
          warrantyProvider: null,
          warrantyDurationMonths: 0,
          price: new Prisma.Decimal('120.00'),
          currency: 'EGP',
          quantity: 5,
          status: ProductStatus.PUBLISHED,
          supplier: {
            id: '00000000-0000-4000-8000-000000000004',
            supplierId: '00000000-0000-4000-8000-000000000004',
            businessName: 'Supplier',
            status: SupplierStatus.APPROVED,
            owner: { status: AccountStatus.ACTIVE, deletedAt: null },
          },
          category: { nameEn: 'Networking', isActive: true },
          brand: { nameEn: 'Example', status: BrandStatus.APPROVED },
          images: [],
        },
      },
    ],
  };

  function createService() {
    const prismaMock = {
      cart: { findUnique: jest.fn().mockResolvedValue(cart) },
      checkout: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(),
    };
    const cartServiceMock = {
      resolveCart: jest.fn().mockResolvedValue({ id: cart.id }),
    };
    return {
      service: new CheckoutsService(
        prismaMock as unknown as PrismaService,
        cartServiceMock as unknown as CartService,
      ),
      prismaMock,
    };
  }

  it('quotes current totals and reports observed-price changes', async () => {
    const { service } = createService();

    const response = await service.quote(undefined, 'guest-cart-secret');

    expect(response.data).toMatchObject({
      subtotal: 240,
      currency: 'EGP',
      requiresPriceConfirmation: true,
      canCheckout: true,
      priceChanges: [
        {
          itemId: cart.items[0].id,
          previousUnitPrice: 100,
          currentUnitPrice: 120,
        },
      ],
    });
  });

  it('requires explicit price confirmation before creating checkout', async () => {
    const { service, prismaMock } = createService();
    const input = Object.assign(new CreateCheckoutDto(), {
      fullName: 'Test Customer',
      phone: '+201234567890',
      deliveryAddress: Object.assign(new DeliveryAddressDto(), {
        governorate: 'Cairo',
        city: 'Nasr City',
        streetAddress: 'Main Street 1',
      }),
      confirmPriceChanges: false,
    });

    await expect(
      service.create(
        undefined,
        {},
        'guest-cart-secret',
        'retry-key-123456',
        input,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
