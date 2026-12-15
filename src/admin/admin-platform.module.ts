import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminPlatformController } from './admin-platform.controller';
import {
  AdminDashboardPreferencesController,
  AdminPlatformOperationsController,
  AnalyticsExportsController,
  PublicPlatformController,
  SupplierPlatformController,
} from './platform-operations.controller';
import { AdminPlatformService } from './admin-platform.service';
import { PlatformOperationsService } from './platform-operations.service';

@Module({
  imports: [AuthModule],
  controllers: [
    AdminPlatformController,
    PublicPlatformController,
    AdminPlatformOperationsController,
    AdminDashboardPreferencesController,
    AnalyticsExportsController,
    SupplierPlatformController,
  ],
  providers: [AdminPlatformService, PlatformOperationsService],
})
export class AdminPlatformModule {}
