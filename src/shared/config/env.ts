import { z } from 'zod';

/**
 * Cấu hình đọc từ biến môi trường, kiểm tra kiểu một lần duy nhất.
 * Chỉ dùng ở phía máy chủ (infrastructure / composition root) – có kiểm tra kiến trúc chặn client import.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().default('file:./.data/wyskil.db'),
  TURSO_AUTH_TOKEN: z.string().default(''),
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  AUTH_SECRET: z.string().default(''),
  MAX_DEVICES: z.coerce.number().int().min(1).max(20).default(3),

  BANK_CODE: z.string().default('MBBank'),
  BANK_BIN: z.string().default(''),
  BANK_ACCOUNT_NO: z.string().default('0000000000'),
  BANK_ACCOUNT_NAME: z.string().default('WYSKIL'),
  ORDER_CODE_PREFIX: z.string().regex(/^[A-Za-z]{2,6}$/).default('WYS'),
  ORDER_TTL_MINUTES: z.coerce.number().int().min(5).max(24 * 60).default(30),
  QR_IMAGE_BASE: z.string().url().default('https://vietqr.app/img'),

  SEPAY_WEBHOOK_AUTH: z.enum(['hmac', 'apikey']).default('hmac'),
  SEPAY_WEBHOOK_SECRET: z.string().default(''),
  SEPAY_WEBHOOK_APIKEY: z.string().default(''),

  RESEND_API_KEY: z.string().default(''),
  MAIL_FROM: z.string().default('Wyskil <hello@wyskil.com>'),
  CRON_SECRET: z.string().default(''),

  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_CHAT_ID: z.string().default(''),

  GOOGLE_DRIVE_CLIENT_EMAIL: z.string().default(''),
  GOOGLE_DRIVE_PRIVATE_KEY: z.string().default(''),
  GOOGLE_DRIVE_FOLDER_ID: z.string().default(''),

  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  FACEBOOK_CLIENT_ID: z.string().default(''),
  FACEBOOK_CLIENT_SECRET: z.string().default(''),
  GITHUB_CLIENT_ID: z.string().default(''),
  GITHUB_CLIENT_SECRET: z.string().default(''),

  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Cấu hình .env không hợp lệ: ' + parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.AUTH_SECRET.length < 32) {
    throw new Error('AUTH_SECRET phải dài ít nhất 32 ký tự khi chạy production');
  }
  cached = parsed.data;
  return cached;
}

/** Chỉ dùng trong test */
export function resetEnvCache() { cached = null; }
