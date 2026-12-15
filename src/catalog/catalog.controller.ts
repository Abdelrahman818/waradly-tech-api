import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { SpecificationFieldsService } from './specification-fields.service';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import { ProductQueryDto, ProductSort } from './dto/product-query.dto';
import { SearchSuggestionsDto } from './dto/search-suggestions.dto';

@ApiTags('Catalog')
@Controller()
export class CatalogController {
  constructor(
    private readonly catalogService: CatalogService,
    private readonly specificationFieldsService: SpecificationFieldsService,
  ) {}

  @Get('homepage')
  @ApiOperation({ summary: 'Get current public homepage catalog sections' })
  homepage() {
    return this.catalogService.getHomepage();
  }

  @Get('search/suggestions')
  @ApiOperation({ summary: 'Get product and supplier search suggestions' })
  searchSuggestions(@Query() query: SearchSuggestionsDto) {
    return this.catalogService.searchSuggestions(query.query);
  }

  @Get('products')
  @ApiOperation({ summary: 'List published marketplace products' })
  @ApiOkResponse({ description: 'Paginated published product listings' })
  @ApiQuery({
    name: 'sort',
    required: false,
    enum: ProductSort,
    description: 'Product ordering',
  })
  listProducts(@Query() query: ProductQueryDto) {
    return this.catalogService.listProducts(query);
  }

  @Get('products/compare')
  @ApiOperation({ summary: 'Compare two or three published products' })
  @ApiQuery({
    name: 'ids',
    required: true,
    description: 'Comma-separated product UUIDs (maximum three)',
  })
  compareProducts(@Query('ids') ids?: string) {
    if (!ids) {
      throw new BadRequestException('Product ids are required');
    }

    return this.catalogService.compareProducts(ids);
  }

  @Get('products/:slug')
  @ApiOperation({ summary: 'Get a published product by slug' })
  @ApiParam({ name: 'slug', example: 'managed-network-switch' })
  @ApiOkResponse({ description: 'Published product details' })
  async getProduct(@Param('slug') slug: string) {
    const product = await this.catalogService.getProduct(slug);
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return {
      success: true,
      message: 'Product retrieved',
      data: product,
      meta: null,
    };
  }

  @Get('categories')
  @ApiOperation({ summary: 'List active product categories' })
  listCategories(@Query() query: PaginationQueryDto) {
    return this.catalogService.listCategories(query);
  }

  @Get('categories/:slug')
  @ApiOperation({ summary: 'Get an active category and its products' })
  getCategory(@Param('slug') slug: string, @Query() query: PaginationQueryDto) {
    return this.catalogService.getCategory(slug, query);
  }

  @Get('categories/:slug/specification-fields')
  @ApiOperation({ summary: 'Get active category specification fields' })
  specificationFields(@Param('slug') slug: string) {
    return this.specificationFieldsService.listPublic(slug);
  }

  @Get('brands')
  @ApiOperation({ summary: 'List approved product brands' })
  listBrands(@Query() query: PaginationQueryDto) {
    return this.catalogService.listBrands(query);
  }

  @Get('brands/:slug')
  @ApiOperation({ summary: 'Get an approved brand and its products' })
  getBrand(@Param('slug') slug: string, @Query() query: PaginationQueryDto) {
    return this.catalogService.getBrand(slug, query);
  }

  @Get('suppliers')
  @ApiOperation({ summary: 'List approved supplier profiles' })
  listSuppliers(@Query() query: PaginationQueryDto) {
    return this.catalogService.listSuppliers(query);
  }

  @Get('suppliers/:username/products')
  @ApiOperation({ summary: 'List products from an approved supplier' })
  listSupplierProducts(
    @Param('username') username: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.catalogService.listSupplierProducts(username, query);
  }

  @Get('suppliers/:username')
  @ApiOperation({ summary: 'Get an approved supplier profile' })
  @ApiParam({ name: 'username', example: 'network-equipment-eg' })
  async getSupplier(@Param('username') username: string) {
    const supplier = await this.catalogService.getSupplier(username);
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    return {
      success: true,
      message: 'Supplier retrieved',
      data: supplier,
      meta: null,
    };
  }
}
