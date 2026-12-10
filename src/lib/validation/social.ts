import { z } from 'zod';
import { optionalText, requiredText, slug, uuid } from './common';

export const profileSchema = z.object({
  username: z.string().trim().regex(/^[A-Za-z0-9_]{3,24}$/, '3–24 letters, numbers or underscores'),
  displayName: optionalText(60, 'Display name'),
  bio: optionalText(280, 'Bio'),
  homeCitySlug: z.preprocess((v) => (v === '' ? undefined : v), slug.optional()),
  visitsPublic: z.boolean(),
  savedPublic: z.boolean(),
});
export type ProfileInput = z.input<typeof profileSchema>;

export const collectionSchema = z.object({
  title: requiredText(1, 80, 'Title'),
  description: optionalText(500, 'Description'),
  isPublic: z.boolean().default(false),
});
export type CollectionInput = z.input<typeof collectionSchema>;

export const REPORT_REASONS = {
  spam: 'Spam',
  promotional: 'Promotional content or advertising',
  inappropriate: 'Inappropriate or offensive',
  harassment: 'Harassment or hate',
  stolen_image: 'Stolen photo (not taken by the poster)',
  copyright: 'Copyright complaint (it’s my work)',
  privacy: 'Privacy violation (shows me or my information)',
  incorrect_info: 'Incorrect information',
  duplicate: 'Duplicate of another place',
  closed: 'Place has closed permanently',
  fake_review: 'Fake or paid review',
  other: 'Something else',
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export const REPORT_TARGETS = ['location', 'post', 'photo', 'profile', 'collection'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const reportSchema = z
  .object({
    targetType: z.enum(REPORT_TARGETS),
    targetId: uuid,
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
    details: optionalText(2000, 'Details'),
    contactEmail: z.preprocess((v) => (v === '' ? undefined : v), z.string().email('Enter a valid email').max(200).optional()),
    duplicateOfSlug: z.preprocess((v) => (v === '' ? undefined : v), z.string().max(120).optional()),
  })
  .refine((v) => !['copyright', 'privacy', 'stolen_image', 'other'].includes(v.reason) || (v.details?.length ?? 0) >= 10, {
    message: 'Please tell us a little more (at least 10 characters)',
    path: ['details'],
  });
export type ReportInput = z.input<typeof reportSchema>;

export const appealSchema = z.object({
  moderationActionId: z.coerce.number().int().positive().optional(),
  message: requiredText(20, 2000, 'Your appeal'),
});
