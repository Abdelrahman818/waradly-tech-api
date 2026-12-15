import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminBrandSuggestionsController } from './admin-brand-suggestions.controller';
import { SupplierBrandSuggestionsController } from './brand-suggestions.controller';
import { BrandSuggestionsService } from './brand-suggestions.service';

@Module({
  imports: [AuthModule],
  controllers: [
    AdminBrandSuggestionsController,
    SupplierBrandSuggestionsController,
  ],
  providers: [BrandSuggestionsService],
})
export class BrandSuggestionsModule {}
