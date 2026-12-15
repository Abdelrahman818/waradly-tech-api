import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { AdminCatalogController } from './admin-catalog.controller';
import { AdminCatalogService } from './admin-catalog.service';
import { AdminSpecificationFieldsController } from './admin-specification-fields.controller';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { SpecificationFieldsService } from './specification-fields.service';

@Module({
  imports: [AuthModule],
  controllers: [
    CatalogController,
    AdminCatalogController,
    AdminSpecificationFieldsController,
  ],
  providers: [
    AdminCatalogService,
    CatalogService,
    SpecificationFieldsService,
    FirebaseAuthGuard,
    FirebaseTokenVerifier,
  ],
})
export class CatalogModule {}
