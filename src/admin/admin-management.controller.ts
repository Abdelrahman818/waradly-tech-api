import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import {
  AdminManagementQueryDto,
  UpdateAdminSupplierStatusDto,
  UpdateAdminUserStatusDto,
} from './dto/admin-management.dto';
import { AdminManagementService } from './admin-management.service';

@ApiTags('Admin management')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@Controller('admin')
export class AdminManagementController {
  constructor(private readonly management: AdminManagementService) {}

  @Get('suppliers')
  @RequirePermissions('suppliers.manage')
  @ApiOperation({ summary: 'List suppliers for Admin' })
  listSuppliers(@Query() query: AdminManagementQueryDto) {
    return this.management.listSuppliers(query);
  }

  @Get('suppliers/:supplierId')
  @RequirePermissions('suppliers.manage')
  @ApiOperation({ summary: 'Get an Admin supplier record' })
  @ApiParam({ name: 'supplierId', format: 'uuid' })
  getSupplier(@Param('supplierId', ParseUUIDPipe) supplierId: string) {
    return this.management.getSupplier(supplierId);
  }

  @Patch('suppliers/:supplierId/status')
  @RequirePermissions('suppliers.manage')
  @ApiOperation({ summary: 'Update supplier application status' })
  @ApiParam({ name: 'supplierId', format: 'uuid' })
  updateSupplierStatus(
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() input: UpdateAdminSupplierStatusDto,
  ) {
    return this.management.updateSupplierStatus(supplierId, input);
  }

  @Get('users')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'List application users for Admin' })
  listUsers(@Query() query: AdminManagementQueryDto) {
    return this.management.listUsers(query);
  }

  @Get('users/:userId')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Get an Admin user record' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  getUser(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.management.getUser(userId);
  }

  @Patch('users/:userId/status')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Activate or suspend a user account' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  updateUserStatus(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() input: UpdateAdminUserStatusDto,
  ) {
    return this.management.updateUserStatus(userId, input);
  }

  @Get('customers')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'List customers for Admin' })
  listCustomers(@Query() query: AdminManagementQueryDto) {
    return this.management.listCustomers(query);
  }

  @Get('customers/:userId')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Get an Admin customer record' })
  @ApiParam({ name: 'userId', format: 'uuid' })
  getCustomer(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.management.getCustomer(userId);
  }
}
