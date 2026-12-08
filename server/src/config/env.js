import dotenv from 'dotenv';
import { z } from 'zod';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_NAME: z.string().default('NOW9'),
  API_VERSION: z.string().default('v1'),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  MONGO_URI: z.string().trim().default('mongodb://127.0.0.1:27017/now9'),

  FRONTEND_URL: z.string().trim().default('https://now9-two.vercel.app'),
  CORS_ORIGINS: z
    .string()
    .default(
      'http://localhost:3000,http://localhost:5173,https://now9-two.vercel.app,https://now9-seven.vercel.app,https://*.vercel.app'
    ),

  JWT_ACCESS_SECRET: z.string().default('dev_now9_access_secret_key_change_in_production_32chars'),
  JWT_REFRESH_SECRET: z.string().default('dev_now9_refresh_secret_key_change_in_production_32chars'),
  JWT_ACCESS_EXPIRE: z.string().default('15m'),
  JWT_REFRESH_EXPIRE: z.string().default('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  COOKIE_SECURE: z.string().transform((v) => v === 'true').default('false'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  AWS_REGION: z.string().trim().default('ap-south-2'),
  AWS_S3_BUCKET: z.string().trim().default(''),
  AWS_ACCESS_KEY_ID: z.string().trim().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().trim().default(''),

  SMTP_HOST: z.string().trim().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.string().transform((v) => v === 'true').default('false'),
  SMTP_USER: z.string().trim().default(''),
  SMTP_PASS: z.string().trim().default(''),
  EMAIL_FROM: z.string().trim().default('noreply@now9.in'),

  REDIS_ENABLED: z.string().transform((v) => v === 'true').default('false'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),

  MAX_IMAGE_SIZE_MB: z.coerce.number().positive().default(5),
  MAX_VIDEO_SIZE_MB: z.coerce.number().positive().default(100),
  MAX_DOCUMENT_SIZE_MB: z.coerce.number().positive().default(20),

  SOCKET_ENABLED: z.string().transform((v) => v !== 'false').default('true'),
  REPORT_TIMEZONE: z.string().default('Asia/Kolkata'),
  API_DOCS_ENABLED: z.string().transform((v) => v !== 'false').default('true'),
  GOOGLE_CLIENT_ID: z.string().trim().default('')
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Environment validation failed:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const config = parsed.data;

if (config.NODE_ENV === 'production') {
  const weakSecrets = [
    config.JWT_ACCESS_SECRET.includes('change_in_production'),
    config.JWT_REFRESH_SECRET.includes('change_in_production'),
    config.JWT_ACCESS_SECRET.includes('change_me'),
    config.JWT_REFRESH_SECRET.includes('change_me'),
    config.JWT_ACCESS_SECRET.length < 32,
    config.JWT_REFRESH_SECRET.length < 32
  ];
  if (weakSecrets.some(Boolean)) {
    throw new Error('Production requires strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (32+ chars)');
  }
}

export const env = Object.freeze({
  ...config,
  BCRYPT_SALT_ROUNDS: config.NODE_ENV === 'test' ? 4 : config.BCRYPT_SALT_ROUNDS,
  corsOriginList: config.CORS_ORIGINS.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
});

const OFFICIAL_VERCEL_ORIGINS = [
  'https://now9-two.vercel.app',
  'https://now9-seven.vercel.app'
];

export function isAllowedCorsOrigin(origin) {
  if (!origin) return true;
  const normalized = String(origin).trim().replace(/\/+$/, '');
  if (OFFICIAL_VERCEL_ORIGINS.includes(normalized)) {
    return true;
  }
  if (/^https:\/\/now9(-[a-zA-Z0-9-]+)?\.vercel\.app$/.test(normalized)) {
    return true;
  }
  if (env.FRONTEND_URL && normalized === env.FRONTEND_URL.replace(/\/+$/, '')) {
    return true;
  }
  return env.corsOriginList.some((allowed) => {
    if (allowed === '*') return true;
    if (allowed === normalized) return true;
    if (allowed.includes('*')) {
      const escaped = allowed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-zA-Z0-9-]+');
      return new RegExp(`^${escaped}$`).test(normalized);
    }
    return false;
  });
}
