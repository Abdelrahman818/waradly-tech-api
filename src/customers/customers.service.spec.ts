import { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PrismaService } from '../prisma/prisma.service';
import { CustomersService } from './customers.service';

const user = {
  id: '00000000-0000-4000-8000-000000000001',
} as AuthenticatedUser;
const uniqueConstraintError = new Prisma.PrismaClientKnownRequestError(
  'Unique constraint failed',
  { code: 'P2002', clientVersion: 'test' },
);

describe('CustomersService', () => {
  it('returns the profile when concurrent initialization wins the unique insert', async () => {
    const profile = {
      id: 'profile-id',
      governorate: 'Cairo',
      city: 'Cairo',
      streetAddress: null,
      deliveryNotes: null,
    };
    const prisma = {
      customerProfile: {
        upsert: jest.fn().mockRejectedValue(uniqueConstraintError),
        findUnique: jest.fn().mockResolvedValue(profile),
      },
    } as unknown as PrismaService;
    const service = new CustomersService(prisma);

    await expect(service.getProfile(user)).resolves.toMatchObject({
      success: true,
      data: profile,
    });
  });

  it('applies profile changes when another request creates the profile first', async () => {
    const profile = {
      id: 'profile-id',
      governorate: null,
      city: 'Alexandria',
      streetAddress: 'Main Street',
      deliveryNotes: null,
    };
    const update = jest.fn().mockResolvedValue(profile);
    const prisma = {
      customerProfile: {
        upsert: jest.fn().mockRejectedValue(uniqueConstraintError),
        update,
      },
    } as unknown as PrismaService;
    const service = new CustomersService(prisma);

    await expect(
      service.updateProfile(user, { city: 'Alexandria' }),
    ).resolves.toMatchObject({ success: true, data: profile });
    expect(update).toHaveBeenCalledWith({
      where: { userId: user.id },
      data: { city: 'Alexandria' },
    });
  });

  it('does not swallow errors other than unique-constraint races', async () => {
    const error = new Error('Database connection failed');
    const prisma = {
      customerProfile: {
        upsert: jest.fn().mockRejectedValue(error),
      },
    } as unknown as PrismaService;
    const service = new CustomersService(prisma);

    await expect(service.getProfile(user)).rejects.toBe(error);
  });
});
