import {
  NotFoundException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { initializeApp, getApps } from 'firebase-admin/app';
import { FirebaseAuthError, getAuth } from 'firebase-admin/auth';

export interface FirebaseIdentity {
  uid: string;
  email?: string;
  emailVerified: boolean;
  phoneNumber?: string;
  displayName?: string;
}

const invalidTokenCodes = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
]);

@Injectable()
export class FirebaseTokenVerifier {
  constructor(private readonly config: ConfigService) {}

  async verifyIdToken(token: string): Promise<FirebaseIdentity> {
    const auth = this.getAuth();

    try {
      const decoded = await auth.verifyIdToken(token);
      return {
        uid: decoded.uid,
        email: decoded.email,
        emailVerified: decoded.email_verified === true,
        phoneNumber: decoded.phone_number,
        displayName:
          typeof decoded.name === 'string' ? decoded.name : undefined,
      };
    } catch (error) {
      if (
        error instanceof FirebaseAuthError &&
        invalidTokenCodes.has(error.code)
      ) {
        throw new UnauthorizedException(
          'Invalid or expired Firebase ID token',
          {
            cause: error,
          },
        );
      }

      throw error;
    }
  }

  async getUserByUid(uid: string): Promise<FirebaseIdentity> {
    try {
      const user = await this.getAuth().getUser(uid);
      return {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        phoneNumber: user.phoneNumber,
        displayName: user.displayName,
      };
    } catch (error) {
      if (
        error instanceof FirebaseAuthError &&
        error.code === 'auth/user-not-found'
      ) {
        throw new NotFoundException('Firebase user not found', {
          cause: error,
        });
      }
      throw error;
    }
  }

  private getAuth() {
    const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
    if (!projectId) {
      throw new ServiceUnavailableException(
        'Firebase authentication is not configured',
      );
    }
    const app =
      getApps().find((candidate) => candidate.name === 'waradly-auth') ??
      initializeApp({ projectId }, 'waradly-auth');
    return getAuth(app);
  }
}
