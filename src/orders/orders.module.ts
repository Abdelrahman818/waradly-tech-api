import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { CheckoutsModule } from '../checkouts/checkouts.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  GuestOrdersController,
  OrdersController,
  SupplierOrdersController,
} from './orders.controller';
import { AdminOrdersController } from './admin-orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [AuthModule, CheckoutsModule, NotificationsModule],
  controllers: [
    AdminOrdersController,
    OrdersController,
    SupplierOrdersController,
    GuestOrdersController,
  ],
  providers: [OrdersService, FirebaseAuthGuard, FirebaseTokenVerifier],
})
export class OrdersModule {}
