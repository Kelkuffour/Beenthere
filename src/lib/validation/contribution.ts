import { z } from 'zod';
import { optionalText, photoItemSchema, requiredText, rightsConfirmed, slug, spendingSchema, uuid, visitDate } from './common';

export const photoPostSchema = z.object({
  locationId: uuid,
  photos: z.array(photoItemSchema).min(1, 'Add at least one photo').max(10, 'Up to 10 photos at a time'),
  body: optionalText(2000, 'Your note'),
  visitDate,
  spending: spendingSchema.optional(),
  rightsConfirmed,
});
export type PhotoPostInput = z.input<typeof photoPostSchema>;

export const reviewSchema = z
  .object({
    locationId: uuid,
    rating: z.coerce.number({ error: 'Choose a rating' }).int().min(1, 'Choose a rating').max(5),
    body: requiredText(40, 4000, 'Your review'),
    visitDate,
    wouldRecommend: z.boolean().nullable().default(null),
    wouldReturn: z.boolean().nullable().default(null),
    subRatings: z.record(slug, z.coerce.number().int().min(1).max(5)).default({}),
    spending: spendingSchema.optional(),
    photos: z.array(photoItemSchema).max(10).default([]),
    rightsConfirmed: z.boolean().default(false),
  })
  .refine((v) => v.photos.length === 0 || v.rightsConfirmed, {
    message: 'Please confirm these are your photos or you have permission to share them',
    path: ['rightsConfirmed'],
  });
export type ReviewInput = z.input<typeof reviewSchema>;

export const reviewUpdateSchema = z.object({
  postId: uuid,
  rating: z.coerce.number().int().min(1).max(5),
  body: requiredText(40, 4000, 'Your review'),
  visitDate,
  wouldRecommend: z.boolean().nullable().default(null),
  wouldReturn: z.boolean().nullable().default(null),
  subRatings: z.record(slug, z.coerce.number().int().min(1).max(5)).default({}),
  spending: spendingSchema.nullable().optional(),
});
export type ReviewUpdateInput = z.input<typeof reviewUpdateSchema>;
