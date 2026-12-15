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
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import {
  BrandSuggestionsQueryDto,
  DecideBrandSuggestionDto,
} from './dto/brand-suggestion.dto';
import { BrandSuggestionsService } from './brand-suggestions.service';

@ApiTags('Admin brand suggestions')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('catalog.manage')
@Controller('admin')
export class AdminBrandSuggestionsController {
  constructor(private readonly suggestions: BrandSuggestionsService) {}

  @Get('brand-suggestions')
  @ApiOperation({ summary: 'List supplier brand suggestions' })
  list(@Query() query: BrandSuggestionsQueryDto) {
    return this.suggestions.listAdmin(query);
  }

  @Patch('brand-suggestions/:suggestionId')
  @ApiOperation({ summary: 'Approve or reject a supplier brand suggestion' })
  @ApiParam({ name: 'suggestionId', format: 'uuid' })
  decide(
    @Param('suggestionId', ParseUUIDPipe) suggestionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: DecideBrandSuggestionDto,
  ) {
    return this.suggestions.decide(suggestionId, user.id, input);
  }
}
