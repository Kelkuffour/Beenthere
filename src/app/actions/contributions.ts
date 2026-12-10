'use server';

import { revalidatePath } from 'next/cache';
import { duplicateCheckSchema, locationCreateSchema, suggestedEditSchema, type LocationCreateInput, type SuggestedEditInput } from '@/lib/validation/location';
import type { PhotoPostInput, ReviewInput, ReviewUpdateInput } from '@/lib/validation/contribution';
import { uuid } from '@/lib/validation/common';
import { getViewer, requireContributor } from '@/server/auth/viewer';
import { AppError, toActionError, zodFieldErrors, type ActionResult } from '@/server/errors';
import { enforceRateLimit, clientIp } from '@/server/rate-limit';
import { checkDuplicates, createLocation, type CandidateView, type CreateLocationResult } from '@/server/services/locations';
import { createPhotoPost, createReview, deletePost, updateReview } from '@/server/services/posts';
import { suggestEdit } from '@/server/services/governance';

export async function checkDuplicatesAction(raw: unknown): Promise<ActionResult<{ verdict: string; matches: CandidateView[] }>> {
  try {
    const viewer = await getViewer();
    await enforceRateLimit('checkDuplicates', viewer?.id ?? await clientIp());
    const input = duplicateCheckSchema.parse(raw);
    return { ok: true, data: await checkDuplicates(viewer?.id ?? null, input) };
  } catch (e) { return toActionError(e); }
}

export async function createLocationAction(raw: LocationCreateInput): Promise<ActionResult<CreateLocationResult>> {
  try {
    const viewer = await requireContributor();
    const parsed = locationCreateSchema.safeParse(raw);
    if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
    const result = await createLocation(viewer, parsed.data);
    if (result.status === 'created') revalidatePath('/');
    return { ok: true, data: result };
  } catch (e) { return toActionError(e); }
}

export async function photoPostAction(raw: PhotoPostInput): Promise<ActionResult<{ slug: string }>> {
  try {
    const viewer = await requireContributor();
    const r = await createPhotoPost(viewer, raw);
    revalidatePath(`/places/${r.slug}`);
    return { ok: true, data: { slug: r.slug } };
  } catch (e) { return toActionError(e); }
}

export async function reviewAction(raw: ReviewInput): Promise<ActionResult<{ slug: string }>> {
  try {
    const viewer = await requireContributor();
    const r = await createReview(viewer, raw);
    revalidatePath(`/places/${r.slug}`);
    return { ok: true, data: { slug: r.slug } };
  } catch (e) { return toActionError(e); }
}

export async function updateReviewAction(raw: ReviewUpdateInput): Promise<ActionResult<{ slug: string }>> {
  try {
    const viewer = await requireContributor();
    const r = await updateReview(viewer, raw);
    revalidatePath(`/places/${r.slug}`);
    return { ok: true, data: r };
  } catch (e) { return toActionError(e); }
}

export async function deletePostAction(postId: string): Promise<ActionResult<{ slug: string }>> {
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('unauthorized', 'Please sign in to continue.');
    const r = await deletePost(viewer, uuid.parse(postId));
    revalidatePath(`/places/${r.slug}`);
    return { ok: true, data: r };
  } catch (e) { return toActionError(e); }
}

export async function suggestEditAction(raw: SuggestedEditInput): Promise<ActionResult<{ id: string }>> {
  try {
    const viewer = await requireContributor();
    const parsed = suggestedEditSchema.safeParse(raw);
    if (!parsed.success) throw new AppError('invalid', 'Please check the highlighted fields.', { fieldErrors: zodFieldErrors(parsed.error.issues) });
    return { ok: true, data: await suggestEdit(viewer, raw) };
  } catch (e) { return toActionError(e); }
}
