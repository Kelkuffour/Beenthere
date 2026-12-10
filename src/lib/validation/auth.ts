import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const password = z.string().min(10, 'Use at least 10 characters').max(128, 'That password is too long');

export const signInSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(128), next: z.string().optional() });
export const signUpSchema = z.object({
  email,
  password,
  username: z.string().trim().regex(/^[A-Za-z0-9_]{3,24}$/, '3–24 letters, numbers or underscores'),
  acceptTerms: z.literal(true, { error: 'Please accept the terms and community guidelines' }),
  next: z.string().optional(),
});
export const magicLinkSchema = z.object({ email, next: z.string().optional() });
export const resetRequestSchema = z.object({ email });
export const newPasswordSchema = z.object({ password });
