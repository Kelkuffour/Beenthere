import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/public-env';
import { env } from '../env';

/** Service-role client. SERVER ONLY — bypasses RLS. Used for Storage writes and auth admin. */
export function supabaseAdmin() {
  const key = env().SUPABASE_SERVICE_ROLE_KEY;
  if (!publicEnv.supabaseUrl || !key) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL are required for this operation');
  }
  return createClient(publicEnv.supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
