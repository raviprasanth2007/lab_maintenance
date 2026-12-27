import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_NAME: z.string().default('LabSphere'),
  APP_URL: z.string().default('http://localhost:5173'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(8).max(15).default(12),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  MAX_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(15),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_SIZE_BYTES: z.coerce.number().int().positive().default(10485760),
  DEFAULT_CURRENCY: z.string().default('INR'),
  DEFAULT_TAX_RATE: z.coerce.number().min(0).max(100).default(18),
  DEFAULT_PO_APPROVAL_THRESHOLD: z.coerce.number().min(0).default(100000),
  SEED_DEMO_USERS: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
});

const parsed = envSchema.safeParse({
  ...process.env,
  // Safe fallback ONLY for unit-test runs without a .env file
  DATABASE_URL:
    process.env.DATABASE_URL ??
    (process.env.NODE_ENV === 'test' ? 'mysql://test:test@localhost:3306/labsphere_test' : undefined),
  JWT_ACCESS_SECRET:
    process.env.JWT_ACCESS_SECRET ??
    (process.env.NODE_ENV === 'test' ? 'test-access-secret-key-min-32-bytes-long' : undefined),
  JWT_REFRESH_SECRET:
    process.env.JWT_REFRESH_SECRET ??
    (process.env.NODE_ENV === 'test' ? 'test-refresh-secret-key-min-32-bytes-long' : undefined),
});

if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed. Check backend/.env or .env.example.');
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const corsOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
