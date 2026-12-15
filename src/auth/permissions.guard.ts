import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedRequest } from './authenticated-request';
import { REQUIRED_ADMIN_PERMISSIONS } from './require-permissions.decorator';
import type { AdminPermissionKey } from './admin-permissions';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    if (user.isSuperAdmin) {
      return true;
    }

    const requiredPermissions = this.reflector.getAllAndOverride<
      AdminPermissionKey[]
    >(REQUIRED_ADMIN_PERMISSIONS, [context.getHandler(), context.getClass()]);
    if (!requiredPermissions?.length) {
      throw new ForbiddenException('Admin permission is required');
    }

    const assignments = await this.prisma.adminUserRole.findMany({
      where: { userId: user.id },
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
    const granted = new Set(
      assignments.flatMap((assignment) =>
        assignment.role.permissions.map(
          (rolePermission) => rolePermission.permission.key,
        ),
      ),
    );
    const missing = requiredPermissions.filter(
      (permission) => !granted.has(permission),
    );
    if (missing.length > 0) {
      throw new ForbiddenException(
        `Missing required Admin permission: ${missing.join(', ')}`,
      );
    }
    return true;
  }
}
