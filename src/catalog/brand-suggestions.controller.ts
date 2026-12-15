import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { CreateBrandSuggestionDto } from './dto/brand-suggestion.dto';
import { BrandSuggestionsService } from './brand-suggestions.service';

@ApiTags('Supplier brand suggestions')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller()
export class SupplierBrandSuggestionsController {
  constructor(private readonly suggestions: BrandSuggestionsService) {}

  @Post('supplier/brand-suggestions')
  @ApiOperation({ summary: 'Suggest a brand for Admin review' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateBrandSuggestionDto,
  ) {
    return this.suggestions.create(user.id, input);
  }
}
