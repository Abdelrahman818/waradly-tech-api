import { Module } from '@nestjs/common';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';

@Module({
  controllers: [CustomersController],
  providers: [CustomersService, FirebaseAuthGuard, FirebaseTokenVerifier],
})
export class CustomersModule {}
