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

import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './authenticated-user';
import { AuthController } from './auth.controller';

describe('AuthController', () => {
  const user = {
    id: 'user-id',
    email: 'user@example.test',
    phone: null,
    fullName: null,
    preferredLanguage: 'en',
    isSuperAdmin: false,
  } as AuthenticatedUser;

  it('detects supplier role from an existing supplier profile', async () => {
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      adminUserRole: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const controller = new AuthController(prisma);

    await expect(controller.getCurrentUser(user)).resolves.toMatchObject({
      data: { accountRole: 'supplier' },
    });
  });

  it('prioritizes an assigned admin role over supplier profile', async () => {
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      adminUserRole: {
        findFirst: jest.fn().mockResolvedValue({ roleId: 'admin-role' }),
      },
    } as unknown as PrismaService;
    const controller = new AuthController(prisma);

    await expect(controller.getCurrentUser(user)).resolves.toMatchObject({
      data: { accountRole: 'admin' },
    });
  });
});
