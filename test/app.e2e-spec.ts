jest.mock('firebase-admin/app', () => ({
  getApps: jest.fn().mockReturnValue([]),
  initializeApp: jest.fn(),
}));
jest.mock('firebase-admin/auth', () => ({
  FirebaseAuthError: class FirebaseAuthError extends Error {
    code = 'auth/invalid-id-token';
  },
  getAuth: jest.fn(),
}));

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Prisma } from '@prisma/client';
import { HttpExceptionFilter } from '../src/common/http-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';
import { AppModule } from './../src/app.module';

describe('API foundation (e2e)', () => {
  let app: INestApplication<App>;
  const product = {
    id: '00000000-0000-4000-8000-000000000001',
    nameEn: 'Managed Network Switch',
    nameAr: 'مبدّل شبكات مُدار',
    descriptionEn: 'Managed switch for business networks.',
    descriptionAr: 'مبدّل مُدار لشبكات الأعمال.',
    slug: 'managed-network-switch',
    modelNumber: 'WN-SW-24',
    price: new Prisma.Decimal('8450.00'),
    currency: 'EGP',
    condition: 'NEW',
    quantity: 12,
    warrantyProvider: 'SUPPLIER',
    warrantyDurationMonths: 12,
    specifications: { ports: 24 },
    status: 'PUBLISHED',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    category: {
      id: '00000000-0000-4000-8000-000000000002',
      nameEn: 'Networking',
      nameAr: 'الشبكات',
      slug: 'networking',
    },
    brand: {
      id: '00000000-0000-4000-8000-000000000003',
      nameEn: 'Waradly Networks',
      nameAr: 'وردلي للشبكات',
      slug: 'waradly-networks',
      logoUrl: null,
    },
    supplier: {
      id: '00000000-0000-4000-8000-000000000004',
      businessName: 'Network Equipment Egypt',
      username: 'network-equipment-eg',
      isVerified: true,
      verifiedUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    images: [
      {
        secureUrl: 'https://cdn.example.test/switch.webp',
        altTextEn: '24-port managed switch',
        altTextAr: 'مبدّل مُدار بـ 24 منفذًا',
        sortOrder: 0,
        isPrimary: true,
      },
    ],
  };
  const findProducts = jest
    .fn<Promise<unknown[]>, [Prisma.ProductFindManyArgs]>()
    .mockResolvedValue([product]);
  const findProduct = jest
    .fn<Promise<unknown>, [Prisma.ProductFindFirstArgs]>()
    .mockResolvedValue(product);
  const queryRaw = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
  const prismaMock = {
    $queryRaw: queryRaw,
    cart: {
      create: jest.fn().mockImplementation(
        (args: {
          data: {
            userId?: string | null;
            guestTokenHash?: string | null;
          };
        }) =>
          Promise.resolve({
            id: '00000000-0000-4000-8000-000000000005',
            userId: args.data.userId ?? null,
            guestTokenHash: args.data.guestTokenHash ?? null,
            status: 'ACTIVE',
            items: [],
          }),
      ),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    product: {
      findMany: findProducts,
      findFirst: findProduct,
      count: jest.fn().mockResolvedValue(1),
    },
    productReview: {
      groupBy: jest.fn().mockResolvedValue([]),
    },
    category: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    brand: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    supplier: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    notification: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  it('GET /api/v1/health returns the API liveness envelope', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect({
        success: true,
        message: 'API is healthy',
        data: { status: 'ok' },
        meta: null,
      });
  });

  it('GET /api/v1/health/ready checks database readiness', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200)
      .expect({
        success: true,
        message: 'API and database are ready',
        data: { status: 'ready' },
        meta: null,
      });
  });

  it('reports database readiness failures with a 503 response', () => {
    queryRaw.mockRejectedValueOnce(new Error('database connection failed'));

    return request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(503)
      .expect({
        success: false,
        message: 'Database is not ready',
        error: { code: 'SERVICE_UNAVAILABLE', details: [] },
      });
  });

  it('returns a consistent error envelope for unknown routes', () => {
    return request(app.getHttpServer())
      .get('/api/v1/not-found')
      .expect(404)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          error: { code: 'NOT_FOUND', details: [] },
        });
      });
  });

  it('rejects anonymous access to the current-user route', () => {
    return request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .expect(401)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          error: { code: 'UNAUTHORIZED' },
        });
      });
  });

  it('requires an authenticated account to create or read a cart', async () => {
    await request(app.getHttpServer()).post('/api/v1/cart').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/cart')
      .set('X-Guest-Cart-Token', 'legacy-guest-token')
      .expect(401);
    await request(app.getHttpServer()).get('/api/v1/cart').expect(401);
  });

  it('requires an authenticated account for checkout operations', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/checkouts/quote')
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/checkouts/quote')
      .set('X-Guest-Cart-Token', 'legacy-guest-token')
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/checkouts')
      .send({})
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/checkouts/CHK-unauthorized')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/checkouts/CHK-unauthorized/receipt')
      .expect(401);
  });

  it('protects customer order history with Firebase authentication', () => {
    return request(app.getHttpServer())
      .get('/api/v1/orders')
      .expect(401)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          error: { code: 'UNAUTHORIZED' },
        });
      });
  });

  it('protects supplier application and profile routes', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/applications')
      .send({
        businessName: 'Example Supplier',
        username: 'example-supplier',
      })
      .expect(401);

    return request(app.getHttpServer())
      .get('/api/v1/supplier/profile')
      .expect(401);
  });

  it('rejects anonymous Cloudinary upload-signature requests', () => {
    return request(app.getHttpServer())
      .post('/api/v1/media/upload-signatures')
      .send({ purpose: 'product_image' })
      .expect(401)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          error: { code: 'UNAUTHORIZED' },
        });
      });
  });

  it('lists published products with validated filters and pagination', () => {
    return request(app.getHttpServer())
      .get(
        '/api/v1/products?page=2&pageSize=5&category=networking&condition=NEW&minPrice=500&maxPrice=9000&sort=price_asc&search=switch',
      )
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: true,
          data: [
            {
              slug: 'managed-network-switch',
              price: 8450,
              imageUrl: 'https://cdn.example.test/switch.webp',
              category: { slug: 'networking' },
              supplier: { username: 'network-equipment-eg' },
            },
          ],
          meta: { page: 2, pageSize: 5, total: 1, totalPages: 1 },
        });
        expect(body).toHaveProperty('data.0.supplier.phone', null);
      })
      .then(() => {
        const findManyArgs = findProducts.mock.calls[0][0];
        expect(findManyArgs).toMatchObject({
          skip: 5,
          take: 5,
          orderBy: [{ price: 'asc' }, { id: 'asc' }],
          where: {
            status: 'PUBLISHED',
            condition: 'NEW',
            supplier: {
              is: {
                status: 'APPROVED',
                owner: {
                  is: { status: 'ACTIVE', deletedAt: null },
                },
              },
            },
            price: { gte: 500, lte: 9000 },
            category: {
              is: { slug: 'networking', isActive: true },
            },
          },
        });
      });
  });

  it('rejects invalid pagination input', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products?pageSize=101')
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          message: 'Validation failed',
          error: { code: 'VALIDATION_ERROR' },
        });
        expect(body).toHaveProperty('error.details');
      });
  });

  it('resolves product comparison before the product-slug route', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/compare?ids=not-a-uuid')
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          error: { code: 'BAD_REQUEST' },
        });
      });
  });

  it('rejects an inverted product price range', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products?minPrice=100&maxPrice=50')
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          message: 'minPrice must not exceed maxPrice',
          error: { code: 'BAD_REQUEST' },
        });
      });
  });

  it('returns active categories from the catalog', () => {
    prismaMock.category.findMany.mockResolvedValueOnce([
      {
        id: '00000000-0000-4000-8000-000000000002',
        nameEn: 'Networking',
        nameAr: 'الشبكات',
        slug: 'networking',
        descriptionEn: null,
        descriptionAr: null,
        imageUrl: null,
        parent: null,
      },
    ]);
    prismaMock.category.count.mockResolvedValueOnce(1);

    return request(app.getHttpServer())
      .get('/api/v1/categories')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveProperty('data', [
          expect.objectContaining({ slug: 'networking' }),
        ]);
        expect(body).toHaveProperty('meta', {
          page: 1,
          pageSize: 20,
          total: 1,
          totalPages: 1,
        });
      });
  });

  it('returns approved public supplier profiles without owner contact details', () => {
    prismaMock.supplier.findFirst.mockResolvedValueOnce({
      id: '00000000-0000-4000-8000-000000000004',
      businessName: 'Network Equipment Egypt',
      username: 'network-equipment-eg',
      description: 'Network hardware supplier.',
      logoUrl: null,
      governorate: 'Cairo',
      city: 'Nasr City',
      isVerified: true,
      verifiedUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    return request(app.getHttpServer())
      .get('/api/v1/suppliers/network-equipment-eg')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: true,
          data: {
            businessName: 'Network Equipment Egypt',
            username: 'network-equipment-eg',
            isVerified: true,
          },
        });
        expect(body).not.toHaveProperty('data.ownerUserId');
        expect(body).toHaveProperty('data.phone', null);
      });
  });

  it('does not expose unpublished products', () => {
    findProduct.mockResolvedValueOnce(null);
    return request(app.getHttpServer())
      .get('/api/v1/products/unpublished-product')
      .expect(404)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          success: false,
          error: { code: 'NOT_FOUND' },
        });
      });
  });

  afterAll(async () => {
    await app.close();
  });
});
