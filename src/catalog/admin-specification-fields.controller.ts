import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CreateSpecificationFieldDto,
  UpdateSpecificationFieldDto,
} from './dto/specification-field.dto';
import { SpecificationFieldsService } from './specification-fields.service';

@ApiTags('Admin catalog')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('catalog.manage')
@Controller('admin')
export class AdminSpecificationFieldsController {
  constructor(
    private readonly specificationFieldsService: SpecificationFieldsService,
  ) {}

  @Get('categories/:categoryId/specification-fields')
  @ApiOperation({ summary: 'List category specification fields for Admin' })
  @ApiParam({ name: 'categoryId', format: 'uuid' })
  list(@Param('categoryId', ParseUUIDPipe) categoryId: string) {
    return this.specificationFieldsService.list(categoryId);
  }

  @Post('categories/:categoryId/specification-fields')
  @ApiOperation({ summary: 'Create a category specification field' })
  @ApiParam({ name: 'categoryId', format: 'uuid' })
  create(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() input: CreateSpecificationFieldDto,
  ) {
    return this.specificationFieldsService.create(categoryId, input);
  }

  @Get('specification-fields/:fieldId')
  @ApiOperation({ summary: 'Get an Admin specification field' })
  @ApiParam({ name: 'fieldId', format: 'uuid' })
  get(@Param('fieldId', ParseUUIDPipe) fieldId: string) {
    return this.specificationFieldsService.get(fieldId);
  }

  @Patch('specification-fields/:fieldId')
  @ApiOperation({ summary: 'Update a specification field' })
  @ApiParam({ name: 'fieldId', format: 'uuid' })
  update(
    @Param('fieldId', ParseUUIDPipe) fieldId: string,
    @Body() input: UpdateSpecificationFieldDto,
  ) {
    return this.specificationFieldsService.update(fieldId, input);
  }

  @Delete('specification-fields/:fieldId')
  @ApiOperation({ summary: 'Delete a specification field' })
  @ApiParam({ name: 'fieldId', format: 'uuid' })
  delete(@Param('fieldId', ParseUUIDPipe) fieldId: string) {
    return this.specificationFieldsService.delete(fieldId);
  }
}
