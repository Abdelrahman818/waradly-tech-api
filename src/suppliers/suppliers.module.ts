import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { SuperAdminGuard } from '../auth/super-admin.guard';
import { MediaModule } from '../media/media.module';
import { AdminSupplierVerificationsController } from './admin-supplier-verifications.controller';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';
import { SupplierProductsService } from './supplier-products.service';
import { SupplierVerificationsService } from './supplier-verifications.service';

@Module({
  imports: [AuthModule, MediaModule],
  controllers: [SuppliersController, AdminSupplierVerificationsController],
  providers: [
    SuppliersService,
    SupplierProductsService,
    SupplierVerificationsService,
    FirebaseAuthGuard,
    FirebaseTokenVerifier,
    SuperAdminGuard,
  ],
})
export class SuppliersModule {}
