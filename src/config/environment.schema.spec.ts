import { environmentSchema } from './environment.schema';

const productionEnvironment: Record<string, string> = {
  NODE_ENV: 'production',
  PORT: '8000',
  API_PREFIX: 'api/v1',
  DATABASE_URL: 'postgresql://db.example.test/waradly',
  FIREBASE_PROJECT_ID: 'waradly-production',
  SUPER_ADMIN_FIREBASE_UID: 'configured-super-admin',
  CLOUDINARY_CLOUD_NAME: 'waradly',
  CLOUDINARY_API_KEY: 'configured-api-key',
  CLOUDINARY_API_SECRET: 'configured-api-secret',
  CORS_ORIGINS: 'https://waradly.example.test,https://admin.example.test',
};

describe('environmentSchema', () => {
  it('accepts a complete production environment', () => {
    const { error } = environmentSchema.validate(productionEnvironment);

    expect(error).toBeUndefined();
  });

  it.each([
    'DATABASE_URL',
    'FIREBASE_PROJECT_ID',
    'SUPER_ADMIN_FIREBASE_UID',
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
    'CORS_ORIGINS',
  ])('requires %s in production', (name) => {
    const environment = { ...productionEnvironment };
    delete environment[name];

    const { error } = environmentSchema.validate(environment, {
      abortEarly: false,
    });

    expect(error?.details.some((detail) => detail.path[0] === name)).toBe(true);
  });

  it.each([
    {
      name: 'demo Firebase projects',
      field: 'FIREBASE_PROJECT_ID',
      value: 'demo-waradly',
    },
    {
      name: 'the local Super Admin identity',
      field: 'SUPER_ADMIN_FIREBASE_UID',
      value: 'waradly-local-super-admin',
    },
    {
      name: 'loopback database URLs',
      field: 'DATABASE_URL',
      value: 'postgresql://postgres:postgres@localhost:5432/waradly',
    },
    {
      name: 'IPv4 loopback database URLs',
      field: 'DATABASE_URL',
      value: 'postgresql://postgres:postgres@127.42.0.1:5432/waradly',
    },
    {
      name: 'non-HTTPS or loopback browser origins',
      field: 'CORS_ORIGINS',
      value: 'http://localhost:3000',
    },
    {
      name: 'localhost subdomain browser origins',
      field: 'CORS_ORIGINS',
      value: 'https://admin.localhost',
    },
    {
      name: 'the Firebase Auth emulator',
      field: 'FIREBASE_AUTH_EMULATOR_HOST',
      value: '127.0.0.1:9099',
    },
  ])('rejects $name in production', ({ field, value }) => {
    const { error } = environmentSchema.validate({
      ...productionEnvironment,
      [field]: value,
    });

    expect(error?.details.some((detail) => detail.path[0] === field)).toBe(
      true,
    );
  });

  it('keeps Firebase and Cloudinary optional during local development', () => {
    const { error } = environmentSchema.validate({
      NODE_ENV: 'development',
    });

    expect(error).toBeUndefined();
  });
});
