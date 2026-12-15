import * as Joi from 'joi';
import { isIP } from 'node:net';

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  return (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized === '::1' ||
    (isIP(normalized) === 4 && normalized.startsWith('127.'))
  );
}

export const environmentSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(8000),
  API_PREFIX: Joi.string()
    .pattern(/^[a-zA-Z0-9/_-]+$/)
    .default('api/v1'),
  FIREBASE_PROJECT_ID: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string()
      .pattern(/^(?!demo-)[a-z0-9-]+$/)
      .required(),
    otherwise: Joi.string().min(1),
  }),
  SUPER_ADMIN_FIREBASE_UID: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string().invalid('waradly-local-super-admin').required().min(1),
    otherwise: Joi.string().optional(),
  }),
  FIREBASE_AUTH_EMULATOR_HOST: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.forbidden(),
    otherwise: Joi.string().optional(),
  }),
  CLOUDINARY_CLOUD_NAME: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string().required().min(1),
    otherwise: Joi.string().min(1),
  }),
  CLOUDINARY_API_KEY: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string().required().min(1),
    otherwise: Joi.string().min(1),
  }),
  CLOUDINARY_API_SECRET: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string().required().min(1),
    otherwise: Joi.string().min(1),
  }),
  CORS_ORIGINS: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string()
      .required()
      .min(1)
      .custom((value: unknown, helpers) => {
        if (typeof value !== 'string') return helpers.error('any.invalid');
        const origins = value.split(',').map((origin) => origin.trim());
        const hasInvalidOrigin = origins.some((origin: string) => {
          if (!origin) return true;
          try {
            const parsed = new URL(origin);
            return (
              parsed.protocol !== 'https:' ||
              isLoopbackHost(parsed.hostname) ||
              parsed.origin !== origin
            );
          } catch {
            return true;
          }
        });
        return hasInvalidOrigin ? helpers.error('any.invalid') : value;
      }, 'production CORS origins'),
    otherwise: Joi.string().default('http://localhost:3000'),
  }),
  DATABASE_URL: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string()
      .uri({ scheme: ['postgres', 'postgresql'] })
      .custom((value: unknown, helpers) => {
        if (typeof value !== 'string') return helpers.error('any.invalid');
        try {
          const hostname = new URL(value).hostname;
          return isLoopbackHost(hostname)
            ? helpers.error('any.invalid')
            : value;
        } catch {
          return helpers.error('any.invalid');
        }
      }, 'production PostgreSQL URL')
      .required(),
    otherwise: Joi.string()
      .uri({ scheme: ['postgres', 'postgresql'] })
      .default(
        'postgresql://postgres:postgres@localhost:5432/waradly?schema=public',
      ),
  }),
});
