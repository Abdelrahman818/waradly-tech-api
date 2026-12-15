import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { FirebaseAuthGuard } from './firebase-auth.guard';
import { FirebaseTokenVerifier } from './firebase-token-verifier';
import { OptionalFirebaseAuthGuard } from './optional-firebase-auth.guard';
import { PermissionsGuard } from './permissions.guard';
import { SuperAdminGuard } from './super-admin.guard';

@Module({
  controllers: [AuthController],
  providers: [
    FirebaseAuthGuard,
    FirebaseTokenVerifier,
    OptionalFirebaseAuthGuard,
    PermissionsGuard,
    SuperAdminGuard,
  ],
  exports: [
    FirebaseAuthGuard,
    FirebaseTokenVerifier,
    OptionalFirebaseAuthGuard,
    PermissionsGuard,
    SuperAdminGuard,
  ],
})
export class AuthModule {}
