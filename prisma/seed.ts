import {
  AccountStatus,
  AdminRole,
  BrandStatus,
  PrismaClient,
  ProductCondition,
  ProductStatus,
  SupplierStatus,
} from '@prisma/client';
import { getApps, initializeApp } from 'firebase-admin/app';
import { FirebaseAuthError, getAuth } from 'firebase-admin/auth';

const prisma = new PrismaClient();
const seededSuperAdminUid = 'waradly-local-super-admin';
const adminPermissionDescriptions = [
  ['catalog.manage', 'Manage categories, brands, and specifications.'],
  ['products.moderate', 'Review and moderate product listings.'],
  ['suppliers.manage', 'Manage supplier accounts and profiles.'],
  ['users.manage', 'Manage customer and user accounts.'],
  ['orders.manage', 'Manage marketplace orders.'],
  ['content.moderate', 'Moderate reviews, questions, and reports.'],
  ['plans.manage', 'Manage supplier service plans.'],
  ['finance.manage', 'Review payment requests and finance operations.'],
  ['verification.review', 'Review supplier verification requests.'],
  ['marketing.manage', 'Manage promotions and marketing content.'],
  ['support.manage', 'Manage customer support tickets.'],
  ['settings.manage', 'Manage platform settings.'],
  ['analytics.read', 'Read platform analytics and reports.'],
  ['audit.read', 'Read administrative audit logs.'],
  ['activity.read', 'Read platform activity events.'],
] as const;

const categories = [
  {
    nameEn: 'Networking test products',
    nameAr: 'منتجات اختبار الشبكات',
    slug: 'local-networking',
    descriptionEn: 'Synthetic networking equipment for local testing.',
    descriptionAr: 'معدات شبكات افتراضية للاختبار المحلي.',
    sortOrder: 0,
  },
  {
    nameEn: 'Computers and laptops',
    nameAr: 'الحواسيب وأجهزة الكمبيوتر المحمولة',
    slug: 'local-computers',
    descriptionEn: 'Synthetic computers and accessories for local testing.',
    descriptionAr: 'حواسيب وملحقات افتراضية للاختبار المحلي.',
    sortOrder: 1,
  },
  {
    nameEn: 'Storage devices',
    nameAr: 'أجهزة التخزين',
    slug: 'local-storage',
    descriptionEn: 'Synthetic storage products for local testing.',
    descriptionAr: 'منتجات تخزين افتراضية للاختبار المحلي.',
    sortOrder: 2,
  },
  {
    nameEn: 'Computer accessories',
    nameAr: 'ملحقات الحاسوب',
    slug: 'local-accessories',
    descriptionEn: 'Synthetic computer accessories for local testing.',
    descriptionAr: 'ملحقات حاسوب افتراضية للاختبار المحلي.',
    sortOrder: 3,
  },
];

const brands = [
  {
    nameEn: 'Local Test Brand',
    nameAr: 'علامة الاختبار المحلية',
    slug: 'local-test-brand',
  },
  {
    nameEn: 'Nile Computing',
    nameAr: 'النيل للحوسبة',
    slug: 'local-nile-computing',
  },
  {
    nameEn: 'Cairo Network',
    nameAr: 'شبكات القاهرة',
    slug: 'local-cairo-network',
  },
];

const products = [
  {
    slug: 'local-managed-network-switch',
    nameEn: 'Local Managed Network Switch',
    nameAr: 'مبدّل شبكات مُدار للاختبار',
    modelNumber: 'LOCAL-SW-24',
    descriptionEn: 'Synthetic managed network switch for local API testing.',
    descriptionAr: 'مبدّل شبكات مُدار افتراضي لاختبار الواجهة البرمجية محليًا.',
    price: '8450.00',
    quantity: 12,
    warrantyDurationMonths: 12,
    specifications: { ports: 24, managed: true },
    supplierUsername: 'local-catalog-supplier',
    categorySlug: 'local-networking',
    brandSlug: 'local-test-brand',
  },
  {
    slug: 'local-wifi-access-point',
    nameEn: 'Local Wi-Fi Access Point',
    nameAr: 'نقطة وصول واي فاي للاختبار',
    modelNumber: 'LOCAL-AP-6',
    descriptionEn: 'Synthetic Wi-Fi access point related to the local switch.',
    descriptionAr: 'نقطة وصول واي فاي افتراضية مرتبطة بمبدّل الشبكات المحلي.',
    price: '5920.00',
    quantity: 8,
    warrantyDurationMonths: 6,
    specifications: { standard: 'Wi-Fi 6', mounting: 'Ceiling' },
    supplierUsername: 'local-catalog-supplier',
    categorySlug: 'local-networking',
    brandSlug: 'local-cairo-network',
  },
  {
    slug: 'local-business-laptop',
    nameEn: 'Local Business Laptop',
    nameAr: 'حاسوب محمول للأعمال للاختبار',
    modelNumber: 'LOCAL-LT-14',
    descriptionEn: 'Synthetic business laptop for local marketplace testing.',
    descriptionAr: 'حاسوب محمول افتراضي للأعمال لاختبار السوق محليًا.',
    price: '28900.00',
    quantity: 6,
    warrantyDurationMonths: 24,
    specifications: { screenInches: 14, memoryGb: 16, storageGb: 512 },
    supplierUsername: 'local-electronics-supplier',
    categorySlug: 'local-computers',
    brandSlug: 'local-nile-computing',
  },
  {
    slug: 'local-nvme-drive',
    nameEn: 'Local NVMe Solid State Drive',
    nameAr: 'قرص تخزين NVMe للاختبار',
    modelNumber: 'LOCAL-SSD-1T',
    descriptionEn: 'Synthetic one-terabyte NVMe drive for local testing.',
    descriptionAr: 'قرص NVMe افتراضي بسعة تيرابايت واحد للاختبار المحلي.',
    price: '4250.00',
    quantity: 15,
    warrantyDurationMonths: 36,
    specifications: { capacityGb: 1000, interface: 'NVMe' },
    supplierUsername: 'local-catalog-supplier',
    categorySlug: 'local-storage',
    brandSlug: 'local-nile-computing',
  },
  {
    slug: 'local-usb-headset',
    nameEn: 'Local USB Office Headset',
    nameAr: 'سماعة USB مكتبية للاختبار',
    modelNumber: 'LOCAL-HS-01',
    descriptionEn: 'Synthetic wired headset for local marketplace testing.',
    descriptionAr: 'سماعة سلكية افتراضية لاختبار السوق محليًا.',
    price: '960.00',
    quantity: 20,
    warrantyDurationMonths: 6,
    specifications: { connector: 'USB-A', microphone: true },
    supplierUsername: 'local-electronics-supplier',
    categorySlug: 'local-accessories',
    brandSlug: 'local-test-brand',
  },
  {
    slug: 'local-dual-band-router',
    nameEn: 'Local Dual-Band Router',
    nameAr: 'موجّه ثنائي النطاق للاختبار',
    modelNumber: 'LOCAL-RTR-AX',
    descriptionEn: 'Synthetic dual-band router for local catalog testing.',
    descriptionAr: 'موجّه ثنائي النطاق افتراضي لاختبار الكتالوج محليًا.',
    price: '3150.00',
    quantity: 10,
    warrantyDurationMonths: 12,
    specifications: { bands: ['2.4GHz', '5GHz'], wifiStandard: 'Wi-Fi 6' },
    supplierUsername: 'local-catalog-supplier',
    categorySlug: 'local-networking',
    brandSlug: 'local-cairo-network',
  },
];

function assertLocalEnvironment(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The local demo seed must not run in production.');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to seed local demo data.');
  }

  const databaseHost = new URL(databaseUrl).hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(databaseHost)) {
    throw new Error(
      'The local demo seed only runs against a loopback PostgreSQL database.',
    );
  }

  const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!emulatorHost) {
    throw new Error(
      'FIREBASE_AUTH_EMULATOR_HOST must point to the local Auth Emulator.',
    );
  }

  const emulatorUrl = new URL(`http://${emulatorHost}`);
  if (
    emulatorUrl.protocol !== 'http:' ||
    !['localhost', '127.0.0.1', '::1'].includes(emulatorUrl.hostname) ||
    emulatorUrl.port !== '9099'
  ) {
    throw new Error('The demo seed refuses to contact a remote Auth service.');
  }

  if (!process.env.FIREBASE_PROJECT_ID?.startsWith('demo-')) {
    throw new Error(
      'FIREBASE_PROJECT_ID must use the local demo-* project ID.',
    );
  }
}

async function seedSuperAdmin() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const email = process.env.SA_EMAIL;
  const password = process.env.SA_PWD;
  const configuredUid = process.env.SUPER_ADMIN_FIREBASE_UID;
  if (!projectId || !email || !password || !configuredUid) {
    throw new Error(
      'Set FIREBASE_PROJECT_ID, SA_EMAIL, SA_PWD, and SUPER_ADMIN_FIREBASE_UID in api/.env.',
    );
  }
  if (configuredUid !== seededSuperAdminUid) {
    throw new Error(
      `SUPER_ADMIN_FIREBASE_UID must be ${seededSuperAdminUid} for the local demo seed.`,
    );
  }
  if (password.length < 6) {
    throw new Error('SA_PWD must be at least 6 characters for Firebase Auth.');
  }

  const app =
    getApps().find((candidate) => candidate.name === 'waradly-demo-seed') ??
    initializeApp({ projectId }, 'waradly-demo-seed');
  const auth = getAuth(app);
  let firebaseUser;
  try {
    firebaseUser = await auth.getUser(configuredUid);
  } catch (error) {
    if (
      !(error instanceof FirebaseAuthError) ||
      error.code !== 'auth/user-not-found'
    ) {
      throw error;
    }

    firebaseUser = await auth.createUser({
      uid: configuredUid,
      email,
      password,
      emailVerified: true,
      displayName: 'Waradly Local Super Admin',
    });
  }

  if (firebaseUser.email !== email) {
    throw new Error(
      'The seeded Firebase UID belongs to a different email; resolve the local emulator account before retrying.',
    );
  }

  await auth.updateUser(configuredUid, {
    password,
    email,
    emailVerified: true,
    displayName: 'Waradly Local Super Admin',
    disabled: false,
  });

  return prisma.user.upsert({
    where: { firebaseUid: configuredUid },
    update: {
      email,
      fullName: 'Waradly Local Super Admin',
      status: AccountStatus.ACTIVE,
      deletedAt: null,
      isSuperAdmin: true,
    },
    create: {
      firebaseUid: configuredUid,
      email,
      fullName: 'Waradly Local Super Admin',
      isSuperAdmin: true,
    },
  });
}

async function seedAdminPermissionsAndRole(adminUserId: string): Promise<void> {
  const permissions = await Promise.all(
    adminPermissionDescriptions.map(([key, description]) =>
      prisma.adminPermission.upsert({
        where: { key },
        update: { description },
        create: { key, description },
      }),
    ),
  );
  const role: AdminRole = await prisma.adminRole.upsert({
    where: { name: 'Local Super Admin' },
    update: { description: 'Full administrative access for local testing.' },
    create: {
      name: 'Local Super Admin',
      description: 'Full administrative access for local testing.',
    },
  });

  await Promise.all(
    permissions.map((permission) =>
      prisma.adminRolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      }),
    ),
  );

  await prisma.adminUserRole.upsert({
    where: {
      userId_roleId: { userId: adminUserId, roleId: role.id },
    },
    update: {},
    create: {
      userId: adminUserId,
      roleId: role.id,
      assignedByUserId: adminUserId,
    },
  });
}

async function seedCustomers(): Promise<void> {
  const customers = [
    {
      firebaseUid: 'local-seed-customer-1',
      email: 'customer.one@example.test',
      fullName: 'Local Test Customer One',
      preferredLanguage: 'en',
      governorate: 'Cairo',
      city: 'Nasr City',
      streetAddress: 'Synthetic address for local testing',
    },
    {
      firebaseUid: 'local-seed-customer-2',
      email: 'customer.two@example.test',
      fullName: 'Local Test Customer Two',
      preferredLanguage: 'ar',
      governorate: 'Giza',
      city: '6th of October City',
      streetAddress: 'Synthetic address for local testing',
    },
    {
      firebaseUid: 'local-seed-customer-3',
      email: 'customer.three@example.test',
      fullName: 'Local Test Customer Three',
      preferredLanguage: 'en',
      governorate: 'Alexandria',
      city: 'Alexandria',
      streetAddress: 'Synthetic address for local testing',
    },
  ];

  for (const customer of customers) {
    const user = await prisma.user.upsert({
      where: { firebaseUid: customer.firebaseUid },
      update: {
        email: customer.email,
        fullName: customer.fullName,
        preferredLanguage: customer.preferredLanguage,
        status: AccountStatus.ACTIVE,
      },
      create: {
        firebaseUid: customer.firebaseUid,
        email: customer.email,
        fullName: customer.fullName,
        preferredLanguage: customer.preferredLanguage,
      },
    });

    await prisma.customerProfile.upsert({
      where: { userId: user.id },
      update: {
        governorate: customer.governorate,
        city: customer.city,
        streetAddress: customer.streetAddress,
      },
      create: {
        userId: user.id,
        governorate: customer.governorate,
        city: customer.city,
        streetAddress: customer.streetAddress,
      },
    });
  }
}

async function seedSuppliers() {
  const owners = [
    {
      firebaseUid: 'local-seed-catalog-owner',
      email: 'catalog-owner@example.test',
      fullName: 'Local Catalog Seed Owner',
    },
    {
      firebaseUid: 'local-seed-electronics-owner',
      email: 'electronics-owner@example.test',
      fullName: 'Local Electronics Seed Owner',
    },
    {
      firebaseUid: 'local-seed-pending-owner',
      email: 'pending-owner@example.test',
      fullName: 'Local Pending Supplier Owner',
    },
  ];
  const ownerUsers = await Promise.all(
    owners.map((owner) =>
      prisma.user.upsert({
        where: { firebaseUid: owner.firebaseUid },
        update: {
          email: owner.email,
          fullName: owner.fullName,
          status: AccountStatus.ACTIVE,
        },
        create: owner,
      }),
    ),
  );

  const supplierData = [
    {
      owner: ownerUsers[0],
      username: 'local-catalog-supplier',
      businessName: 'Local Catalog Test Supplier',
      description: 'Synthetic supplier for local API integration testing.',
      status: SupplierStatus.APPROVED,
      isVerified: true,
    },
    {
      owner: ownerUsers[1],
      username: 'local-electronics-supplier',
      businessName: 'Local Electronics Test Supplier',
      description: 'Synthetic electronics supplier for local API testing.',
      status: SupplierStatus.APPROVED,
      isVerified: true,
    },
    {
      owner: ownerUsers[2],
      username: 'local-pending-supplier',
      businessName: 'Local Pending Test Supplier',
      description: 'Synthetic pending supplier for admin review testing.',
      status: SupplierStatus.PENDING,
      isVerified: false,
    },
  ];

  return Promise.all(
    supplierData.map(({ owner, ...supplier }) =>
      prisma.supplier.upsert({
        where: { username: supplier.username },
        update: supplier,
        create: { ...supplier, ownerUserId: owner.id },
      }),
    ),
  );
}

async function seedCatalog(
  suppliers: Awaited<ReturnType<typeof seedSuppliers>>,
) {
  const categoryRecords = await Promise.all(
    categories.map(({ slug, ...category }) =>
      prisma.category.upsert({
        where: { slug },
        update: { ...category, isActive: true },
        create: { ...category, slug, isActive: true },
      }),
    ),
  );
  const brandRecords = await Promise.all(
    brands.map(({ slug, ...brand }) =>
      prisma.brand.upsert({
        where: { slug },
        update: { ...brand, status: BrandStatus.APPROVED },
        create: { ...brand, slug, status: BrandStatus.APPROVED },
      }),
    ),
  );

  const supplierByUsername = new Map(
    suppliers.map((supplier) => [supplier.username, supplier]),
  );
  const categoryBySlug = new Map(
    categoryRecords.map((category) => [category.slug, category]),
  );
  const brandBySlug = new Map(brandRecords.map((brand) => [brand.slug, brand]));

  for (const product of products) {
    const supplier = supplierByUsername.get(product.supplierUsername);
    const category = categoryBySlug.get(product.categorySlug);
    const brand = brandBySlug.get(product.brandSlug);
    if (!supplier || !category || !brand) {
      throw new Error(`Missing seed relation for product ${product.slug}.`);
    }

    const { supplierUsername, categorySlug, brandSlug, ...productData } =
      product;
    const image = {
      secureUrl: '/mock-images/hardware-placeholder.svg',
      publicId: `local-seed/${product.slug}`,
      altTextEn: product.nameEn,
      altTextAr: product.nameAr,
      sortOrder: 0,
      isPrimary: true,
    };
    const relationData = {
      supplierId: supplier.id,
      categoryId: category.id,
      brandId: brand.id,
      condition: ProductCondition.NEW,
      currency: 'EGP',
      status: ProductStatus.PUBLISHED,
    };

    await prisma.product.upsert({
      where: { slug: product.slug },
      update: {
        ...productData,
        ...relationData,
        images: { deleteMany: {}, create: [image] },
      },
      create: {
        ...productData,
        ...relationData,
        images: { create: [image] },
      },
    });
  }
}

async function seed(): Promise<void> {
  assertLocalEnvironment();
  const superAdmin = await seedSuperAdmin();
  await seedAdminPermissionsAndRole(superAdmin.id);
  await seedCustomers();
  const suppliers = await seedSuppliers();
  await seedCatalog(suppliers);

  console.log(
    'Local demo seed completed: 3 customers, 3 suppliers, 4 categories, 3 brands, 6 products, and 1 Super Admin.',
  );
}

seed()
  .catch((error: unknown) => {
    console.error('Local demo seed failed.', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
