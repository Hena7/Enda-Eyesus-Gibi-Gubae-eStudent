import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  it('accepts valid PostgreSQL and server settings in development', () => {
    const config = validateEnv({
      NODE_ENV: 'development',
      PORT: '4000',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/estudent',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3000, https://estudent.pages.dev',
    });

    expect(config.PORT).toBe(4000);
    expect(config.COOKIE_SECURE).toBe(false);
    expect(config.COOKIE_SAME_SITE).toBe('lax');
    expect(config.CORS_ALLOWED_ORIGINS).toEqual([
      'http://localhost:3000',
      'https://estudent.pages.dev',
    ]);
  });

  it('enforces strong JWT_ACCESS_SECRET and TOKEN_HASH_PEPPER in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/estudent',
      }),
    ).toThrow('JWT_ACCESS_SECRET must be at least 32 characters in production');

    const prodConfig = validateEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/estudent',
      JWT_ACCESS_SECRET: 'a-very-strong-production-jwt-secret-over-32-chars',
      TOKEN_HASH_PEPPER: 'a-very-strong-production-token-pepper-over-32-chars',
    });

    expect(prodConfig.COOKIE_SECURE).toBe(true);
    expect(prodConfig.COOKIE_SAME_SITE).toBe('none');
  });

  it('throws descriptive error when DATABASE_URL is missing or invalid', () => {
    expect(() => validateEnv({ NODE_ENV: 'test' })).toThrow('Environment validation failed');
    expect(() => validateEnv({ DATABASE_URL: 'not-a-url' })).toThrow(
      'Environment validation failed',
    );
  });
});
