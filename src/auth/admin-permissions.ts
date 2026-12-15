export const ADMIN_PERMISSION_KEYS = [
  'catalog.manage',
  'products.moderate',
  'suppliers.manage',
  'users.manage',
  'orders.manage',
  'content.moderate',
  'plans.manage',
  'finance.manage',
  'verification.review',
  'marketing.manage',
  'support.manage',
  'settings.manage',
  'analytics.read',
  'audit.read',
  'activity.read',
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSION_KEYS)[number];
