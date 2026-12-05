import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  it('accepts valid PostgreSQL and server settings', () => {
    const config = validateEnv({
      NODE_ENV: 'development',
      PORT: '4000',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/estudent',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3000, https://estudent.pages.dev',
    });

    expect(config.PORT).toBe(4000);
    expect(config.CORS_ALLOWED_ORIGINS).toEqual([
      'http://localhost:3000',
      'https://estudent.pages.dev',
    ]);
  });

  it('throws descriptive error when DATABASE_URL is missing or invalid', () => {
    expect(() => validateEnv({ NODE_ENV: 'test' })).toThrow('Environment validation failed');
    expect(() => validateEnv({ DATABASE_URL: 'not-a-url' })).toThrow(
      'Environment validation failed',
    );
  });
});
