import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtension,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { SuperAdminGuard } from '../auth/super-admin.guard';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  CreateAdminAccountDto,
  CreateAdminRoleDto,
  ReplaceAdminAccountRolesDto,
  ReplaceRolePermissionsDto,
  UpdateAdminRoleDto,
} from './dto/admin-platform.dto';
import { AdminPlatformService } from './admin-platform.service';

@ApiTags('Admin platform')
@ApiBearerAuth()
@ApiExtension('x-required-admin-role', 'Super Admin')
@UseGuards(FirebaseAuthGuard, SuperAdminGuard)
@Controller('admin')
export class AdminPlatformController {
  constructor(private readonly adminPlatform: AdminPlatformService) {}

  @Get('permissions')
  @ApiOperation({ summary: 'List available Admin permissions' })
  listPermissions() {
    return this.adminPlatform.listPermissions();
  }

  @Get('roles')
  @ApiOperation({ summary: 'List Admin roles' })
  listRoles(@Query() query: PaginationQueryDto) {
    return this.adminPlatform.listRoles(query);
  }

  @Post('roles')
  @ApiOperation({ summary: 'Create an Admin role' })
  createRole(@Body() input: CreateAdminRoleDto) {
    return this.adminPlatform.createRole(input);
  }

  @Get('roles/:roleId')
  @ApiOperation({ summary: 'Get an Admin role' })
  @ApiParam({ name: 'roleId', format: 'uuid' })
  getRole(@Param('roleId', ParseUUIDPipe) roleId: string) {
    return this.adminPlatform.getRole(roleId);
  }

  @Patch('roles/:roleId')
  @ApiOperation({ summary: 'Update an Admin role' })
  @ApiParam({ name: 'roleId', format: 'uuid' })
  updateRole(
    @Param('roleId', ParseUUIDPipe) roleId: string,
    @Body() input: UpdateAdminRoleDto,
  ) {
    return this.adminPlatform.updateRole(roleId, input);
  }

  @Delete('roles/:roleId')
  @ApiOperation({ summary: 'Delete an unassigned Admin role' })
  @ApiParam({ name: 'roleId', format: 'uuid' })
  deleteRole(@Param('roleId', ParseUUIDPipe) roleId: string) {
    return this.adminPlatform.deleteRole(roleId);
  }

  @Get('roles/:roleId/permissions')
  @ApiOperation({ summary: 'List permissions assigned to an Admin role' })
  @ApiParam({ name: 'roleId', format: 'uuid' })
  listRolePermissions(@Param('roleId', ParseUUIDPipe) roleId: string) {
    return this.adminPlatform.listRolePermissions(roleId);
  }

  @Put('roles/:roleId/permissions')
  @ApiOperation({ summary: 'Replace all permissions for an Admin role' })
  @ApiParam({ name: 'roleId', format: 'uuid' })
  replaceRolePermissions(
    @Param('roleId', ParseUUIDPipe) roleId: string,
    @Body() input: ReplaceRolePermissionsDto,
  ) {
    return this.adminPlatform.replaceRolePermissions(roleId, input);
  }

  @Get('accounts')
  @ApiOperation({ summary: 'List Admin accounts' })
  listAdminAccounts(@Query() query: PaginationQueryDto) {
    return this.adminPlatform.listAdminAccounts(query);
  }

  @Post('accounts')
  @ApiOperation({ summary: 'Add a Firebase user to the Admin directory' })
  createAdminAccount(@Body() input: CreateAdminAccountDto) {
    return this.adminPlatform.createAdminAccount(input);
  }

  @Get('accounts/:userId')
  @ApiOperation({ summary: 'Get an Admin account' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  getAdminAccount(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.adminPlatform.getAdminAccount(userId);
  }

  @Get('accounts/:userId/roles')
  @ApiOperation({ summary: 'List roles assigned to an Admin account' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  listAccountRoles(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.adminPlatform.listAccountRoles(userId);
  }

  @Put('accounts/:userId/roles')
  @ApiOperation({ summary: 'Replace all roles for an Admin account' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  replaceAccountRoles(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: ReplaceAdminAccountRolesDto,
  ) {
    return this.adminPlatform.replaceAccountRoles(userId, user.id, input);
  }

  @Delete('accounts/:userId/roles/:roleId')
  @ApiOperation({ summary: 'Remove a role from an Admin account' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  @ApiParam({ name: 'roleId', format: 'uuid' })
  removeAccountRole(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('roleId', ParseUUIDPipe) roleId: string,
  ) {
    return this.adminPlatform.removeAccountRole(userId, roleId);
  }
}
