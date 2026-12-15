import type { User } from '@prisma/client';

export type AuthenticatedUser = Pick<
  User,
  | 'id'
  | 'firebaseUid'
  | 'email'
  | 'phone'
  | 'fullName'
  | 'preferredLanguage'
  | 'isSuperAdmin'
>;
