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

import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AccountStatus, Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FirebaseAuthGuard } from './firebase-auth.guard';
import { FirebaseTokenVerifier } from './firebase-token-verifier';

describe('FirebaseAuthGuard', () => {
  const activeUser: User = {
    id: '00000000-0000-4000-8000-000000000001',
    firebaseUid: 'firebase-user',
    email: 'user@example.test',
    phone: null,
    fullName: 'Test User',
    preferredLanguage: 'en',
    status: AccountStatus.ACTIVE,
    deletedAt: null,
    isSuperAdmin: false,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  it('rejects requests without a bearer token', async () => {
    const prisma = { user: { upsert: jest.fn() } } as unknown as PrismaService;
    const verifyIdToken = jest.fn();
    const verifier = {
      verifyIdToken,
    } as unknown as FirebaseTokenVerifier;
    const guard = new FirebaseAuthGuard(verifier, prisma);
    const request = { headers: {} };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    };

    await expect(guard.canActivate(context as never)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it('resolves a verified Firebase identity to an active application user', async () => {
    const upsert = jest
      .fn<Promise<User>, [Prisma.UserUpsertArgs]>()
      .mockResolvedValue(activeUser);
    const prisma = { user: { upsert } } as unknown as PrismaService;
    const verifier = {
      verifyIdToken: jest.fn().mockResolvedValue({
        uid: 'firebase-user',
        email: 'user@example.test',
        emailVerified: true,
      }),
    } as unknown as FirebaseTokenVerifier;
    const guard = new FirebaseAuthGuard(verifier, prisma);
    const request = { headers: { authorization: 'Bearer valid-token' } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    };

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    const upsertArgs = upsert.mock.calls[0][0];
    expect(upsertArgs.where).toEqual({ firebaseUid: 'firebase-user' });
    expect(upsertArgs.create).toMatchObject({
      firebaseUid: 'firebase-user',
      email: 'user@example.test',
    });
    expect(request).toHaveProperty('user.id', activeUser.id);
  });

  it('blocks suspended application users after verifying their token', async () => {
    const prisma = {
      user: {
        upsert: jest.fn().mockResolvedValue({
          ...activeUser,
          status: AccountStatus.SUSPENDED,
        }),
      },
    } as unknown as PrismaService;
    const verifier = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'firebase-user' }),
    } as unknown as FirebaseTokenVerifier;
    const guard = new FirebaseAuthGuard(verifier, prisma);
    const request = { headers: { authorization: 'Bearer valid-token' } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    };

    await expect(guard.canActivate(context as never)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('blocks unverified email identities from protected API routes', async () => {
    const upsert = jest.fn();
    const prisma = { user: { upsert } } as unknown as PrismaService;
    const verifier = {
      verifyIdToken: jest.fn().mockResolvedValue({
        uid: 'firebase-user',
        email: 'user@example.test',
        emailVerified: false,
      }),
    } as unknown as FirebaseTokenVerifier;
    const guard = new FirebaseAuthGuard(verifier, prisma);
    const request = { headers: { authorization: 'Bearer valid-token' } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    };

    await expect(guard.canActivate(context as never)).rejects.toThrow(
      ForbiddenException,
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it('marks only the configured Firebase UID as Super Admin', async () => {
    const previousUid = process.env.SUPER_ADMIN_FIREBASE_UID;
    process.env.SUPER_ADMIN_FIREBASE_UID = 'firebase-user';
    const update = jest.fn().mockResolvedValue({
      ...activeUser,
      isSuperAdmin: true,
    });
    const prisma = {
      user: {
        upsert: jest.fn().mockResolvedValue(activeUser),
        update,
      },
    } as unknown as PrismaService;
    const verifier = {
      verifyIdToken: jest.fn().mockResolvedValue({ uid: 'firebase-user' }),
    } as unknown as FirebaseTokenVerifier;
    const guard = new FirebaseAuthGuard(verifier, prisma);
    const request = { headers: { authorization: 'Bearer valid-token' } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    };

    try {
      await expect(guard.canActivate(context as never)).resolves.toBe(true);
      expect(update).toHaveBeenCalledWith({
        where: { id: activeUser.id },
        data: { isSuperAdmin: true },
      });
      expect(request).toHaveProperty('user.isSuperAdmin', true);
    } finally {
      if (previousUid === undefined) {
        delete process.env.SUPER_ADMIN_FIREBASE_UID;
      } else {
        process.env.SUPER_ADMIN_FIREBASE_UID = previousUid;
      }
    }
  });
});
