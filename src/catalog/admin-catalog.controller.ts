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
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import {
  CreateAdminBrandDto,
  CreateAdminCategoryDto,
  UpdateAdminBrandDto,
  UpdateAdminCategoryDto,
} from './dto/admin-catalog.dto';
import {
  AdminProductsQueryDto,
  ModerateAdminProductDto,
} from './dto/admin-product-moderation.dto';
import { AdminCatalogService } from './admin-catalog.service';

@ApiTags('Admin catalog')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('catalog.manage')
@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly adminCatalog: AdminCatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'List all categories for Admin' })
  listCategories(@Query() query: PaginationQueryDto) {
    return this.adminCatalog.listCategories(query);
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create a category' })
  createCategory(@Body() input: CreateAdminCategoryDto) {
    return this.adminCatalog.createCategory(input);
  }

  @Get('categories/:categoryId')
  @ApiOperation({ summary: 'Get an Admin category' })
  @ApiParam({ name: 'categoryId', format: 'uuid' })
  getCategory(@Param('categoryId', ParseUUIDPipe) categoryId: string) {
    return this.adminCatalog.getCategory(categoryId);
  }

  @Patch('categories/:categoryId')
  @ApiOperation({ summary: 'Update a category' })
  @ApiParam({ name: 'categoryId', format: 'uuid' })
  updateCategory(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() input: UpdateAdminCategoryDto,
  ) {
    return this.adminCatalog.updateCategory(categoryId, input);
  }

  @Delete('categories/:categoryId')
  @ApiOperation({ summary: 'Delete an unused category' })
  @ApiParam({ name: 'categoryId', format: 'uuid' })
  deleteCategory(@Param('categoryId', ParseUUIDPipe) categoryId: string) {
    return this.adminCatalog.deleteCategory(categoryId);
  }

  @Get('products')
  @RequirePermissions('products.moderate')
  @ApiOperation({ summary: 'List products for moderation' })
  listProducts(@Query() query: AdminProductsQueryDto) {
    return this.adminCatalog.listProducts(query);
  }

  @Get('products/:productId')
  @RequirePermissions('products.moderate')
  @ApiOperation({ summary: 'Get a product for moderation' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  getProduct(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.adminCatalog.getProduct(productId);
  }

  @Patch('products/:productId/moderation')
  @RequirePermissions('products.moderate')
  @ApiOperation({ summary: 'Hide, restore, or remove a product' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  moderateProduct(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() input: ModerateAdminProductDto,
  ) {
    return this.adminCatalog.moderateProduct(productId, input);
  }

  @Get('brands')
  @ApiOperation({ summary: 'List all brands for Admin' })
  listBrands(@Query() query: PaginationQueryDto) {
    return this.adminCatalog.listBrands(query);
  }

  @Post('brands')
  @ApiOperation({ summary: 'Create an approved brand' })
  createBrand(@Body() input: CreateAdminBrandDto) {
    return this.adminCatalog.createBrand(input);
  }

  @Get('brands/:brandId')
  @ApiOperation({ summary: 'Get an Admin brand' })
  @ApiParam({ name: 'brandId', format: 'uuid' })
  getBrand(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.adminCatalog.getBrand(brandId);
  }

  @Patch('brands/:brandId')
  @ApiOperation({ summary: 'Update a brand or its review status' })
  @ApiParam({ name: 'brandId', format: 'uuid' })
  updateBrand(
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() input: UpdateAdminBrandDto,
  ) {
    return this.adminCatalog.updateBrand(brandId, input);
  }

  @Delete('brands/:brandId')
  @ApiOperation({ summary: 'Delete a brand not assigned to products' })
  @ApiParam({ name: 'brandId', format: 'uuid' })
  deleteBrand(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.adminCatalog.deleteBrand(brandId);
  }
}
