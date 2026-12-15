import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { CartModule } from './cart/cart.module';
import { CheckoutsModule } from './checkouts/checkouts.module';
import { CustomersModule } from './customers/customers.module';
import { HealthModule } from './health/health.module';
import { MediaModule } from './media/media.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { OrdersModule } from './orders/orders.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { PlansModule } from './plans/plans.module';
import { PromotionsModule } from './promotions/promotions.module';
import { AdminPlatformModule } from './admin/admin-platform.module';
import { AdminManagementModule } from './admin/admin-management.module';
import { BrandSuggestionsModule } from './catalog/brand-suggestions.module';
import { EngagementModule } from './engagement/engagement.module';
import { NotificationsModule } from './notifications/notifications.module';
import { SupportModule } from './support/support.module';
import { DisputesModule } from './disputes/disputes.module';
import { ReportsModule } from './reports/reports.module';
import { environmentSchema } from './config/environment.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationOptions: { abortEarly: false, convert: true },
      validationSchema: environmentSchema,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    PrismaModule,
    AuthModule,
    AdminPlatformModule,
    AdminManagementModule,
    BrandSuggestionsModule,
    EngagementModule,
    NotificationsModule,
    SupportModule,
    DisputesModule,
    ReportsModule,
    CatalogModule,
    CartModule,
    CheckoutsModule,
    OrdersModule,
    SuppliersModule,
    PlansModule,
    PromotionsModule,
    CustomersModule,
    HealthModule,
    MediaModule,
    UsersModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
