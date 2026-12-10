import { z } from 'zod';

export const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid id');
export const slug = z.string().regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'Invalid value').max(60);

/** Trimmed optional text: empty strings become undefined. */
export const optionalText = (max: number, label = 'This') =>
  z.preprocess(
    (v) => (typeof v === 'string' ? (v.trim() === '' ? undefined : v.trim()) : v ?? undefined),
    z.string().max(max, `${label} must be ${max} characters or fewer`).optional(),
  );

export const requiredText = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() : v),
    z.string({ error: `${label} is required` }).min(min, min <= 1 ? `${label} is required` : `${label} needs at least ${min} characters`).max(max, `${label} must be ${max} characters or fewer`),
  );

/** "YYYY-MM-DD", not in the future (allows +1 day for time zones), not before 1990. */
export const visitDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date')
  .refine((d) => !Number.isNaN(Date.parse(d)), 'Choose a valid date')
  .refine((d) => d >= '1990-01-01', 'That date is too far back')
  .refine((d) => Date.parse(d) <= Date.now() + 86_400_000, 'Visit dates can’t be in the future');

export const optionalNumber = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' || v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? undefined : Number(v)), schema.optional());

export const spendingSchema = z.object({
  amount: z.coerce.number({ error: 'Enter an amount' }).positive('Enter an amount above zero').max(9_999_999, 'That amount looks too large'),
  partySize: z.coerce.number().int('Whole people only').min(1, 'At least one person').max(50, 'Up to 50 people'),
});

export const photoItemSchema = z.object({
  uploadId: uuid,
  category: slug.default('other'),
  caption: optionalText(300, 'Caption'),
});

export const rightsConfirmed = z.literal(true, { error: 'Please confirm these are your photos or you have permission to share them' });
