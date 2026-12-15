import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import {
  BulkImportSupplierProductsDto,
  CreateSupplierProductDto,
  UpdateProductVisibilityDto,
  UpdateSupplierProductDto,
} from './dto/supplier-product.dto';
import {
  SupplierApplicationDto,
  UpdateSupplierApplicationDto,
  UpdateSupplierProfileDto,
} from './dto/supplier.dto';
import { CreateSupplierVerificationDto } from './dto/supplier-verification.dto';
import { SuppliersService } from './suppliers.service';
import { SupplierProductsService } from './supplier-products.service';
import { SupplierVerificationsService } from './supplier-verifications.service';

@ApiTags('Supplier applications and profile')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller()
export class SuppliersController {
  constructor(
    private readonly suppliersService: SuppliersService,
    private readonly supplierProductsService: SupplierProductsService,
    private readonly supplierVerifications: SupplierVerificationsService,
  ) {}

  @Post('suppliers/applications')
  @ApiOperation({ summary: 'Submit a supplier application' })
  createApplication(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: SupplierApplicationDto,
  ) {
    return this.suppliersService.createApplication(user.id, input);
  }

  @Get('supplier/application')
  @ApiOperation({ summary: 'Get the current user supplier application' })
  getApplication(@CurrentUser() user: AuthenticatedUser) {
    return this.suppliersService.getApplication(user.id);
  }

  @Patch('supplier/application')
  @ApiOperation({ summary: 'Update the current pending supplier application' })
  updateApplication(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateSupplierApplicationDto,
  ) {
    return this.suppliersService.updateApplication(user.id, input);
  }

  @Get('supplier/profile')
  @ApiOperation({ summary: 'Get the current supplier profile' })
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.suppliersService.getProfile(user.id);
  }

  @Patch('supplier/profile')
  @ApiOperation({ summary: 'Update the current approved supplier profile' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateSupplierProfileDto,
  ) {
    return this.suppliersService.updateProfile(user.id, input);
  }

  @Post('supplier/verifications')
  @ApiOperation({ summary: 'Submit a private supplier identity document' })
  createVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateSupplierVerificationDto,
  ) {
    return this.supplierVerifications.create(user.id, input);
  }

  @Get('supplier/verifications')
  @ApiOperation({ summary: "List the current supplier's verifications" })
  listVerifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.supplierVerifications.listSupplier(
      user.id,
      query.page,
      query.pageSize,
    );
  }

  @Get('supplier/verifications/:verificationId')
  @ApiOperation({ summary: "Get the current supplier's verification" })
  @ApiParam({ name: 'verificationId', format: 'uuid' })
  getVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('verificationId', ParseUUIDPipe) verificationId: string,
  ) {
    return this.supplierVerifications.getSupplier(user.id, verificationId);
  }

  @Get('supplier/products')
  @ApiOperation({ summary: "List the current supplier's products" })
  listProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.supplierProductsService.list(user.id, query);
  }

  @Post('supplier/products')
  @ApiOperation({ summary: 'Create a supplier product draft' })
  createProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateSupplierProductDto,
  ) {
    return this.supplierProductsService.create(user.id, input);
  }

  @Post('supplier/products/import')
  @ApiOperation({
    summary: 'Import up to 100 supplier product drafts using an eligible plan',
  })
  importProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: BulkImportSupplierProductsDto,
  ) {
    return this.supplierProductsService.importProducts(user.id, input);
  }

  @Get('supplier/products/imports/:importId')
  @ApiOperation({
    summary: "Get the current supplier's import status and report",
  })
  @ApiParam({ name: 'importId', format: 'uuid' })
  getProductImport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('importId', ParseUUIDPipe) importId: string,
  ) {
    return this.supplierProductsService.getProductImport(user.id, importId);
  }

  @Get('supplier/products/:productId')
  @ApiOperation({ summary: "Get the current supplier's product" })
  @ApiParam({ name: 'productId', format: 'uuid' })
  getProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.supplierProductsService.get(user.id, productId);
  }

  @Patch('supplier/products/:productId')
  @ApiOperation({ summary: "Update the current supplier's product" })
  @ApiParam({ name: 'productId', format: 'uuid' })
  updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() input: UpdateSupplierProductDto,
  ) {
    return this.supplierProductsService.update(user.id, productId, input);
  }

  @Patch('supplier/products/:productId/visibility')
  @ApiOperation({ summary: 'Change product visibility' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  updateProductVisibility(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() input: UpdateProductVisibilityDto,
  ) {
    return this.supplierProductsService.updateVisibility(
      user.id,
      productId,
      input,
    );
  }

  @Delete('supplier/products/:productId')
  @ApiOperation({ summary: 'Remove a supplier product from sale' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  removeProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.supplierProductsService.remove(user.id, productId);
  }
}
