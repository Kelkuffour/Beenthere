'use server';

import { redirect } from 'next/navigation';
import { magicLinkSchema, newPasswordSchema, resetRequestSchema, signInSchema, signUpSchema } from '@/lib/validation/auth';
import { zodFieldErrors } from '@/lib/validation/field-errors';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { authConfigured, publicEnv } from '@/lib/public-env';
import { supabaseServer } from '@/server/supabase/server';
import { enforceRateLimit, clientIp } from '@/server/rate-limit';
import { AppError } from '@/server/errors';
import { asAnon } from '@/server/db/client';

export interface AuthState { error?: string; fieldErrors?: Record<string, string>; notice?: string; values?: Record<string, string> }

function read(form: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? '')]));
}

/** Links in auth emails always point to the configured site URL, never a request header. */
async function origin() {
  return publicEnv.siteUrl;
}

async function guard(): Promise<string | null> {
  if (!authConfigured) return 'Sign-in isn’t configured on this server yet.';
  try {
    await enforceRateLimit('auth', await clientIp());
  } catch (e) {
    if (e instanceof AppError) return e.message;
    throw e;
  }
  return null;
}

export async function signInAction(_: AuthState, form: FormData): Promise<AuthState> {
  const values = read(form, ['email', 'next']);
  const parsed = signInSchema.safeParse({ ...values, password: String(form.get('password') ?? '') });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), values };
  const blocked = await guard();
  if (blocked) return { error: blocked, values };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) {
    const msg = /confirm/i.test(error.message) ? 'Please confirm your email first — check your inbox for the link.' : 'That email and password don’t match.';
    return { error: msg, values };
  }
  redirect(safeRedirectPath(parsed.data.next));
}

export async function signUpAction(_: AuthState, form: FormData): Promise<AuthState> {
  const values = read(form, ['email', 'username', 'next']);
  const parsed = signUpSchema.safeParse({ ...values, password: String(form.get('password') ?? ''), acceptTerms: form.get('acceptTerms') === 'on' });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), values };
  const blocked = await guard();
  if (blocked) return { error: blocked, values };
  const taken = await asAnon(async (tx) => {
    const [r] = await tx<{ taken: boolean }[]>`select exists (select 1 from profiles where username = ${parsed.data.username}::citext) as taken`;
    return r?.taken ?? false;
  });
  if (taken) return { fieldErrors: { username: 'That username is taken' }, values };

  const supabase = await supabaseServer();
  const next = safeRedirectPath(parsed.data.next, '/settings?welcome=1');
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { username: parsed.data.username },
      emailRedirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: /registered|exists/i.test(error.message) ? 'An account with that email already exists. Try signing in.' : 'We couldn’t create your account. Please try again.', values };
  if (data.session) redirect(next);
  return { notice: `Check ${parsed.data.email} for a link to confirm your account.` };
}

export async function magicLinkAction(_: AuthState, form: FormData): Promise<AuthState> {
  const values = read(form, ['email', 'next']);
  const parsed = magicLinkSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), values };
  const blocked = await guard();
  if (blocked) return { error: blocked, values };
  const supabase = await supabaseServer();
  const next = safeRedirectPath(parsed.data.next);
  // shouldCreateUser false: magic links only sign in existing accounts (sign-up requires accepting terms).
  await supabase.auth.signInWithOtp({ email: parsed.data.email, options: { shouldCreateUser: false, emailRedirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}` } });
  // Same message whether or not the account exists, to avoid account enumeration.
  return { notice: `If there’s an account for ${parsed.data.email}, a sign-in link is on its way.` };
}

export async function resetRequestAction(_: AuthState, form: FormData): Promise<AuthState> {
  const values = read(form, ['email']);
  const parsed = resetRequestSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues), values };
  const blocked = await guard();
  if (blocked) return { error: blocked, values };
  const supabase = await supabaseServer();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent('/auth/reset')}` });
  return { notice: `If there’s an account for ${parsed.data.email}, we’ve sent a link to reset the password.` };
}

export async function newPasswordAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = newPasswordSchema.safeParse({ password: String(form.get('password') ?? '') });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error.issues) };
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: 'Your reset link has expired. Request a new one.' };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: 'We couldn’t update your password. Please try again.' };
  redirect('/settings?password=1');
}
