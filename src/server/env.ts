import 'server-only';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_JWT_SECRET: z.string().optional(),
  STORAGE_DRIVER: z.enum(['supabase', 'local']).default('local'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(4_000_000),
  UPLOAD_DAILY_LIMIT: z.coerce.number().int().positive().default(60),
  CRON_SECRET: z.string().optional(),
  RATE_LIMIT_SALT: z.string().optional(),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | null = null;

/** Validated server environment. Throws a readable error on misconfiguration. */
export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid server environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.STORAGE_DRIVER === 'local' && !process.env.ALLOW_LOCAL_STORAGE_IN_PRODUCTION) {
    throw new Error('STORAGE_DRIVER=local is not allowed in production. Use STORAGE_DRIVER=supabase.');
  }
  cached = parsed.data;
  return cached;
}
