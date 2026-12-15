import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionsGuard } from './permissions.guard';
import { REQUIRED_ADMIN_PERMISSIONS } from './require-permissions.decorator';

describe('PermissionsGuard', () => {
  const handler = jest.fn();
  const controller = class {};

  function createContext(user: { id: string; isSuperAdmin: boolean }) {
    const request = { user };
    return {
      request,
      context: {
        getHandler: () => handler,
        getClass: () => controller,
        switchToHttp: () => ({ getRequest: () => request }),
      },
    };
  }

  it('allows Super Admin without querying role assignments', async () => {
    const findMany = jest.fn();
    const prisma = {
      adminUserRole: { findMany },
    } as unknown as PrismaService;
    const reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector, prisma);
    const { context } = createContext({
      id: 'super-admin-id',
      isSuperAdmin: true,
    });

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('allows an Admin when every required permission is assigned', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        role: {
          permissions: [
            { permission: { key: 'plans.manage' } },
            { permission: { key: 'finance.manage' } },
          ],
        },
      },
    ]);
    const prisma = {
      adminUserRole: { findMany },
    } as unknown as PrismaService;
    const getAllAndOverride = jest
      .fn()
      .mockReturnValue(['plans.manage', 'finance.manage']);
    const reflector = { getAllAndOverride } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector, prisma);
    const { context } = createContext({
      id: 'admin-id',
      isSuperAdmin: false,
    });

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(getAllAndOverride).toHaveBeenCalledWith(REQUIRED_ADMIN_PERMISSIONS, [
      handler,
      controller,
    ]);
    expect(findMany).toHaveBeenCalledWith({
      where: { userId: 'admin-id' },
      select: {
        role: {
          select: {
            permissions: {
              select: { permission: { select: { key: true } } },
            },
          },
        },
      },
    });
  });

  it('denies access when a required permission is missing', async () => {
    const prisma = {
      adminUserRole: {
        findMany: jest.fn().mockResolvedValue([
          {
            role: {
              permissions: [{ permission: { key: 'plans.manage' } }],
            },
          },
        ]),
      },
    } as unknown as PrismaService;
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValue(['plans.manage', 'finance.manage']),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector, prisma);
    const { context } = createContext({
      id: 'admin-id',
      isSuperAdmin: false,
    });

    await expect(guard.canActivate(context as never)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
