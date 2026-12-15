import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { SuperAdminGuard } from '../auth/super-admin.guard';
import { AdminPromotionsController } from './admin-promotions.controller';
import { SupplierPromotionsController } from './promotions.controller';
import { PromotionsService } from './promotions.service';

@Module({
  imports: [AuthModule],
  controllers: [SupplierPromotionsController, AdminPromotionsController],
  providers: [
    PromotionsService,
    FirebaseAuthGuard,
    FirebaseTokenVerifier,
    SuperAdminGuard,
  ],
})
export class PromotionsModule {}
