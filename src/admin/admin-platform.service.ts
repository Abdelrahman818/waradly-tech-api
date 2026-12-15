import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { ADMIN_PERMISSION_KEYS } from '../auth/admin-permissions';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateAdminAccountDto,
  CreateAdminRoleDto,
  ReplaceAdminAccountRolesDto,
  ReplaceRolePermissionsDto,
  UpdateAdminRoleDto,
} from './dto/admin-platform.dto';

const roleInclude = {
  permissions: {
    include: { permission: true },
    orderBy: { permission: { key: 'asc' } },
  },
  _count: { select: { assignments: true } },
} satisfies Prisma.AdminRoleInclude;

const adminAccountSelect = {
  id: true,
  firebaseUid: true,
  email: true,
  phone: true,
  fullName: true,
  status: true,
  isSuperAdmin: true,
  createdAt: true,
  adminRoles: {
    select: {
      assignedAt: true,
      role: { select: { id: true, name: true } },
    },
    orderBy: { assignedAt: 'asc' },
  },
} satisfies Prisma.UserSelect;

@Injectable()
export class AdminPlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly firebase: FirebaseTokenVerifier,
    private readonly config: ConfigService,
  ) {}

  async listRoles(query: PaginationQueryDto) {
    const where: Prisma.AdminRoleWhereInput = {};
    const [items, total] = await Promise.all([
      this.prisma.adminRole.findMany({
        where,
        include: roleInclude,
        orderBy: { name: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.adminRole.count({ where }),
    ]);
    return {
      items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async getRole(roleId: string) {
    const role = await this.prisma.adminRole.findUnique({
      where: { id: roleId },
      include: roleInclude,
    });
    if (!role) {
      throw new NotFoundException('Admin role not found');
    }
    return role;
  }

  async createRole(input: CreateAdminRoleDto) {
    try {
      return await this.prisma.adminRole.create({
        data: input,
        include: roleInclude,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('An Admin role with this name exists');
      }
      throw error;
    }
  }

  async updateRole(roleId: string, input: UpdateAdminRoleDto) {
    try {
      return await this.prisma.adminRole.update({
        where: { id: roleId },
        data: input,
        include: roleInclude,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Admin role not found');
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('An Admin role with this name exists');
      }
      throw error;
    }
  }

  async deleteRole(roleId: string) {
    const role = await this.prisma.adminRole.findUnique({
      where: { id: roleId },
      include: { _count: { select: { assignments: true } } },
    });
    if (!role) {
      throw new NotFoundException('Admin role not found');
    }
    if (role._count.assignments > 0) {
      throw new ConflictException(
        'Remove all Admin account assignments before deleting this role',
      );
    }
    try {
      await this.prisma.adminRole.delete({ where: { id: roleId } });
      return { id: roleId, deleted: true };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2003' || error.code === 'P2025')
      ) {
        throw new ConflictException(
          'This role is assigned and cannot be deleted',
        );
      }
      throw error;
    }
  }

  listPermissions() {
    return this.prisma.adminPermission.findMany({
      select: { id: true, key: true, description: true },
      orderBy: { key: 'asc' },
    });
  }

  async listRolePermissions(roleId: string) {
    const role = await this.prisma.adminRole.findUnique({
      where: { id: roleId },
      select: {
        id: true,
        name: true,
        permissions: {
          select: {
            permission: { select: { id: true, key: true, description: true } },
          },
          orderBy: { permission: { key: 'asc' } },
        },
      },
    });
    if (!role) {
      throw new NotFoundException('Admin role not found');
    }
    return {
      roleId: role.id,
      permissions: role.permissions.map(({ permission }) => permission),
    };
  }

  async replaceRolePermissions(
    roleId: string,
    input: ReplaceRolePermissionsDto,
  ) {
    const permissionKeys =
      input.permissionKeys as (typeof ADMIN_PERMISSION_KEYS)[number][];
    return this.prisma.$transaction(async (transaction) => {
      const role = await transaction.adminRole.findUnique({
        where: { id: roleId },
        select: { id: true },
      });
      if (!role) {
        throw new NotFoundException('Admin role not found');
      }
      const permissions = await transaction.adminPermission.findMany({
        where: { key: { in: permissionKeys } },
        select: { id: true, key: true, description: true },
      });
      if (permissions.length !== permissionKeys.length) {
        throw new BadRequestException('One or more permissions are unknown');
      }
      await transaction.adminRolePermission.deleteMany({ where: { roleId } });
      if (permissions.length > 0) {
        await transaction.adminRolePermission.createMany({
          data: permissions.map((permission) => ({
            roleId,
            permissionId: permission.id,
          })),
        });
      }
      return { roleId, permissions };
    });
  }

  async listAdminAccounts(query: PaginationQueryDto) {
    const where: Prisma.UserWhereInput = {
      OR: [{ isSuperAdmin: true }, { adminRoles: { some: {} } }],
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: adminAccountSelect,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async createAdminAccount(input: CreateAdminAccountDto) {
    const identity = await this.firebase.getUserByUid(input.firebaseUid);
    const existing = await this.prisma.user.findUnique({
      where: { firebaseUid: identity.uid },
    });
    if (existing) {
      if (existing.status !== 'ACTIVE' || existing.deletedAt) {
        throw new ConflictException(
          'A closed or suspended user cannot be added as an Admin account',
        );
      }
      return this.getAdminAccountById(existing.id, false);
    }
    const isSuperAdmin =
      identity.uid === this.config.get<string>('SUPER_ADMIN_FIREBASE_UID');
    const user = await this.prisma.user.create({
      data: {
        firebaseUid: identity.uid,
        email: identity.emailVerified ? (identity.email ?? null) : null,
        phone: identity.phoneNumber ?? null,
        fullName: identity.displayName ?? null,
        isSuperAdmin,
      },
      select: adminAccountSelect,
    });
    return user;
  }

  getAdminAccount(userId: string) {
    return this.getAdminAccountById(userId, true);
  }

  async listAccountRoles(userId: string) {
    await this.getAdminAccountById(userId, true);
    return this.prisma.adminUserRole.findMany({
      where: { userId },
      select: {
        assignedAt: true,
        assignedBy: { select: { id: true, fullName: true, email: true } },
        role: { include: roleInclude },
      },
      orderBy: { assignedAt: 'asc' },
    });
  }

  async replaceAccountRoles(
    userId: string,
    assignedByUserId: string,
    input: ReplaceAdminAccountRolesDto,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: { id: true, status: true, deletedAt: true },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }
      if (user.status !== 'ACTIVE' || user.deletedAt) {
        throw new ConflictException(
          'Roles cannot be assigned to a closed or suspended user',
        );
      }
      const roleIds = input.roleIds;
      const roles = await transaction.adminRole.findMany({
        where: { id: { in: roleIds } },
        select: { id: true },
      });
      if (roles.length !== roleIds.length) {
        throw new BadRequestException('One or more Admin roles are unknown');
      }
      await transaction.adminUserRole.deleteMany({ where: { userId } });
      if (roleIds.length > 0) {
        await transaction.adminUserRole.createMany({
          data: roleIds.map((roleId) => ({
            userId,
            roleId,
            assignedByUserId,
          })),
        });
      }
      return transaction.adminUserRole.findMany({
        where: { userId },
        select: {
          assignedAt: true,
          assignedBy: { select: { id: true, fullName: true, email: true } },
          role: { include: roleInclude },
        },
        orderBy: { assignedAt: 'asc' },
      });
    });
  }

  async removeAccountRole(userId: string, roleId: string) {
    const result = await this.prisma.adminUserRole.deleteMany({
      where: { userId, roleId },
    });
    if (result.count === 0) {
      throw new NotFoundException('Admin account role assignment not found');
    }
    return { userId, roleId, removed: true };
  }

  private async getAdminAccountById(userId: string, requireAdmin: boolean) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: adminAccountSelect,
    });
    if (
      !user ||
      (requireAdmin && !user.isSuperAdmin && user.adminRoles.length === 0)
    ) {
      throw new NotFoundException('Admin account not found');
    }
    return user;
  }
}
