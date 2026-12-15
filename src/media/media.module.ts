import { Module } from '@nestjs/common';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { FirebaseTokenVerifier } from '../auth/firebase-token-verifier';
import { CloudinaryService } from './cloudinary.service';
import { MediaController } from './media.controller';

@Module({
  controllers: [MediaController],
  providers: [CloudinaryService, FirebaseAuthGuard, FirebaseTokenVerifier],
  exports: [CloudinaryService],
})
export class MediaModule {}
