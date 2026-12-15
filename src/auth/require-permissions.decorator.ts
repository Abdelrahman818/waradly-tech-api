import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';
import type { AdminPermissionKey } from './admin-permissions';

export const REQUIRED_ADMIN_PERMISSIONS = 'requiredAdminPermissions';

export const RequirePermissions = (...permissions: AdminPermissionKey[]) =>
  applyDecorators(
    SetMetadata(REQUIRED_ADMIN_PERMISSIONS, permissions),
    ApiExtension('x-required-admin-permissions', permissions),
  );
