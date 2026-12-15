import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { MediaModule } from '../media/media.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminPlansController } from './admin-plans.controller';
import { AdminServicePaymentsController } from './admin-service-payments.controller';
import { PlansController } from './plans.controller';
import { PlansService } from './plans.service';
import { ServicePaymentsService } from './service-payments.service';
import { SupplierServicePaymentsController } from './service-payments.controller';
import { SupplierSubscriptionsController } from './supplier-subscriptions.controller';

@Module({
  imports: [AuthModule, MediaModule, NotificationsModule],
  controllers: [
    PlansController,
    AdminPlansController,
    AdminServicePaymentsController,
    SupplierServicePaymentsController,
    SupplierSubscriptionsController,
  ],
  providers: [
    PlansService,
    ServicePaymentsService,
    FirebaseAuthGuard,
    FirebaseTokenVerifier,
  ],
})
export class PlansModule {}
