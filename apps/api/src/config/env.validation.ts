import { z } from 'zod';

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    if (val === 'true' || val === '1') return true;
    if (val === 'false' || val === '0') return false;
    return undefined;
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_NAME: z.string().min(1).default('eStudent API'),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((val) =>
        val
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection URL'),
    DIRECT_URL: z
      .string()
      .url('DIRECT_URL must be a valid direct PostgreSQL connection URL')
      .optional(),
    JWT_ACCESS_SECRET: z.string().optional(),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    TOKEN_HASH_PEPPER: z.string().optional(),
    COOKIE_SECURE: booleanFromEnv,
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).optional(),
    COOKIE_DOMAIN: z.string().optional(),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100).default(5),
    AUTH_RATE_LIMIT_TTL_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.JWT_ACCESS_SECRET || data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be at least 32 characters in production',
        });
      }
      if (!data.TOKEN_HASH_PEPPER || data.TOKEN_HASH_PEPPER.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TOKEN_HASH_PEPPER'],
          message: 'TOKEN_HASH_PEPPER must be at least 32 characters in production',
        });
      }
    }
  })
  .transform((data) => {
    const isProd = data.NODE_ENV === 'production';
    return {
      ...data,
      JWT_ACCESS_SECRET:
        data.JWT_ACCESS_SECRET ?? 'estudent-dev-only-jwt-secret-change-in-production-32bytes',
      TOKEN_HASH_PEPPER:
        data.TOKEN_HASH_PEPPER ?? 'estudent-dev-only-token-pepper-change-in-production-32b',
      COOKIE_SECURE: data.COOKIE_SECURE ?? isProd,
      COOKIE_SAME_SITE: data.COOKIE_SAME_SITE ?? (isProd ? ('none' as const) : ('lax' as const)),
    };
  });

export type EnvConfig = z.infer<typeof envSchema>;

/** Validates process environment variables at application boot. */
export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Environment validation failed: ${formatted}`);
  }
  return parsed.data;
}
