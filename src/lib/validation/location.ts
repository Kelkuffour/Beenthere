import { z } from 'zod';
import { optionalNumber, optionalText, photoItemSchema, requiredText, rightsConfirmed, slug, uuid, visitDate } from './common';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];
const hoursValue = z.string().regex(/^(closed|([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-4]):[0-5]\d)$/, 'Use HH:MM-HH:MM or closed');
export const openingHoursSchema = z.partialRecord(z.enum(DAYS), hoursValue);

const url = z.preprocess(
  (v) => (typeof v === 'string' ? (v.trim() === '' ? undefined : /^https?:\/\//i.test(v.trim()) ? v.trim() : `https://${v.trim()}`) : v),
  z.string().url('Enter a valid website').max(300).refine((u) => /^https?:\/\//i.test(u), 'Only http(s) links').optional(),
);
const phone = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().regex(/^[0-9 +()-]{6,24}$/, 'Enter a valid phone number').optional(),
);
const email = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : typeof v === 'string' ? v.trim() : v),
  z.string().email('Enter a valid email').max(200).optional(),
);

export const locationDetailsSchema = z.object({
  name: requiredText(2, 120, 'Place name'),
  categorySlug: slug,
  citySlug: slug,
  area: requiredText(2, 80, 'Neighbourhood or area'),
  address: optionalText(200, 'Address'),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  description: optionalText(1000, 'Description'),
  website: url,
  phone,
  contactEmail: email,
  openingHours: openingHoursSchema.optional(),
  priceLevel: optionalNumber(z.number().int().min(1).max(4)),
  facilities: z.array(slug).max(20).default([]),
});

export const duplicateCheckSchema = z.object({
  name: z.string().trim().min(2).max(120),
  categorySlug: slug,
  citySlug: slug,
  area: z.string().trim().max(80).optional(),
  address: z.string().trim().max(200).optional(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const locationCreateSchema = locationDetailsSchema.extend({
  photos: z.array(photoItemSchema).min(1, 'Add at least one original photo').max(10, 'Up to 10 photos at a time'),
  firstNote: optionalText(2000, 'Your note'),
  visitDate: visitDate.optional(),
  rightsConfirmed,
  dismissedCandidateIds: z.array(uuid).max(20).default([]),
  requestReview: z.boolean().default(false),
  reviewNote: optionalText(1000, 'Note'),
});
export type LocationCreateInput = z.input<typeof locationCreateSchema>;
export type LocationCreate = z.output<typeof locationCreateSchema>;

/** Suggested edit: any subset of editable fields plus a note. */
export const suggestedEditSchema = z
  .object({
    locationId: uuid,
    name: optionalText(120, 'Name'),
    categorySlug: slug.optional(),
    area: optionalText(80, 'Area'),
    address: optionalText(200, 'Address'),
    description: optionalText(1000, 'Description'),
    website: url,
    phone,
    contactEmail: email,
    priceLevel: optionalNumber(z.number().int().min(1).max(4)),
    openingHours: openingHoursSchema.optional(),
    facilities: z.array(slug).max(20).optional(),
    lat: optionalNumber(z.number().min(-90).max(90)),
    lng: optionalNumber(z.number().min(-180).max(180)),
    note: optionalText(1000, 'Note'),
  })
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), { message: 'Pick a point on the map', path: ['lat'] });
export type SuggestedEditInput = z.input<typeof suggestedEditSchema>;
