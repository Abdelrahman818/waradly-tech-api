import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { FirebaseAuthGuard } from './firebase-auth.guard';
import type { AuthenticatedRequest } from './authenticated-request';

@Injectable()
export class OptionalFirebaseAuthGuard implements CanActivate {
  constructor(private readonly firebaseAuthGuard: FirebaseAuthGuard) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.headers.authorization) {
      return true;
    }

    return this.firebaseAuthGuard.canActivate(context);
  }
}
