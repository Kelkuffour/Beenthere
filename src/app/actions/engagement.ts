'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { uuid } from '@/lib/validation/common';
import { requireContributor, getViewer } from '@/server/auth/viewer';
import { AppError, toActionError, type ActionResult } from '@/server/errors';
import * as engagement from '@/server/services/engagement';
import type { CollectionInput } from '@/lib/validation/social';

async function viewerOrThrow() {
  const v = await getViewer();
  if (!v) throw new AppError('unauthorized', 'Please sign in to continue.');
  return v;
}

export async function saveAction(locationId: string, saved: boolean): Promise<ActionResult<{ saved: boolean }>> {
  try {
    const viewer = await viewerOrThrow();
    const data = await engagement.setSaved(viewer, uuid.parse(locationId), saved);
    revalidatePath('/saved');
    return { ok: true, data };
  } catch (e) { return toActionError(e); }
}

export async function helpfulAction(target: { postId?: string; photoId?: string }, helpful: boolean): Promise<ActionResult<{ helpful: boolean; count: number }>> {
  try {
    const viewer = await requireContributor();
    const t = z.object({ postId: uuid.optional(), photoId: uuid.optional() }).parse(target);
    return { ok: true, data: await engagement.setHelpful(viewer, t, helpful) };
  } catch (e) { return toActionError(e); }
}

export async function followAction(username: string, follow: boolean): Promise<ActionResult<{ following: boolean }>> {
  try {
    const viewer = await requireContributor();
    const data = await engagement.setFollowing(viewer, z.string().regex(/^[A-Za-z0-9_]{3,24}$/).parse(username), follow);
    revalidatePath(`/u/${username}`);
    return { ok: true, data };
  } catch (e) { return toActionError(e); }
}

export async function visitAction(locationId: string, visitedOn: string | null): Promise<ActionResult> {
  try {
    const viewer = await requireContributor();
    if (visitedOn === null) await engagement.removeVisits(viewer, uuid.parse(locationId));
    else {
      const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => Date.parse(s) <= Date.now() + 86_400_000).parse(visitedOn);
      await engagement.recordVisit(viewer, uuid.parse(locationId), d);
    }
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function createCollectionAction(input: CollectionInput, initialLocationId?: string): Promise<ActionResult<{ id: string }>> {
  try {
    const viewer = await requireContributor();
    const data = await engagement.createCollection(viewer, input, initialLocationId ? uuid.parse(initialLocationId) : undefined);
    revalidatePath('/saved');
    return { ok: true, data };
  } catch (e) { return toActionError(e); }
}

export async function updateCollectionAction(id: string, input: CollectionInput): Promise<ActionResult> {
  try {
    const viewer = await viewerOrThrow();
    await engagement.updateCollection(viewer, uuid.parse(id), input);
    revalidatePath(`/collections/${id}`);
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function deleteCollectionAction(id: string): Promise<ActionResult> {
  try {
    const viewer = await viewerOrThrow();
    await engagement.deleteCollection(viewer, uuid.parse(id));
    revalidatePath('/saved');
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function collectionItemAction(collectionId: string, locationId: string, included: boolean, note?: string): Promise<ActionResult> {
  try {
    const viewer = await viewerOrThrow();
    await engagement.setCollectionItem(viewer, uuid.parse(collectionId), uuid.parse(locationId), included, note?.slice(0, 280) || undefined);
    revalidatePath(`/collections/${collectionId}`);
    return { ok: true };
  } catch (e) { return toActionError(e); }
}
