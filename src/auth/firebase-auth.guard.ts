import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedRequest } from './authenticated-request';
import { FirebaseTokenVerifier } from './firebase-token-verifier';

@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  constructor(
    private readonly tokenVerifier: FirebaseTokenVerifier,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === 'string'
        ? /^Bearer\s+(\S+)$/i.exec(authorization)
        : null;

    if (!match) {
      throw new UnauthorizedException('Bearer token is required');
    }

    const identity = await this.tokenVerifier.verifyIdToken(match[1]);
    if (identity.email && !identity.emailVerified) {
      throw new ForbiddenException('Email verification is required');
    }

    const verifiedContact = {
      ...(identity.emailVerified && identity.email
        ? { email: identity.email }
        : {}),
      ...(identity.phoneNumber ? { phone: identity.phoneNumber } : {}),
    };
    let user = await this.prisma.user.upsert({
      where: { firebaseUid: identity.uid },
      create: {
        firebaseUid: identity.uid,
        isSuperAdmin: process.env.SUPER_ADMIN_FIREBASE_UID === identity.uid,
        ...(identity.emailVerified && identity.email
          ? { email: identity.email }
          : {}),
        ...(identity.phoneNumber ? { phone: identity.phoneNumber } : {}),
        ...(identity.displayName ? { fullName: identity.displayName } : {}),
      },
      update: verifiedContact,
    });

    if (
      process.env.SUPER_ADMIN_FIREBASE_UID === identity.uid &&
      !user.isSuperAdmin
    ) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { isSuperAdmin: true },
      });
    }

    if (user.status !== AccountStatus.ACTIVE || user.deletedAt) {
      throw new ForbiddenException('This account is not active');
    }

    request.user = user;
    return true;
  }
}
