'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ProfileInput } from '@/lib/validation/social';
import { uuid } from '@/lib/validation/common';
import { getViewer } from '@/server/auth/viewer';
import { AppError, toActionError, type ActionResult } from '@/server/errors';
import { updateProfile } from '@/server/services/profiles';
import { deleteAccount } from '@/server/services/account';
import { supabaseServer } from '@/server/supabase/server';
import { asUser } from '@/server/db/client';

export async function updateProfileAction(raw: ProfileInput): Promise<ActionResult<{ username: string }>> {
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('unauthorized', 'Please sign in to continue.');
    const data = await updateProfile(viewer, raw);
    revalidatePath(`/u/${data.username}`);
    revalidatePath('/settings');
    return { ok: true, data };
  } catch (e) { return toActionError(e); }
}

/** Sets the profile photo from one of the viewer's own processed uploads. */
export async function setAvatarAction(uploadId: string | null): Promise<ActionResult> {
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('unauthorized', 'Please sign in to continue.');
    await asUser(viewer.id, async (tx) => {
      if (uploadId === null) {
        await tx`update profiles set avatar_key = null where id = ${viewer.id}`;
        return;
      }
      const [u] = await tx<{ storage_key: string }[]>`
        update media_uploads set consumed_at = now() where id = ${uuid.parse(uploadId)} and user_id = ${viewer.id} and consumed_at is null
        returning storage_key`;
      if (!u) throw new AppError('invalid', 'Please upload the photo again.');
      await tx`update profiles set avatar_key = ${u.storage_key} where id = ${viewer.id}`;
    });
    revalidatePath('/settings');
    return { ok: true };
  } catch (e) { return toActionError(e); }
}

export async function signOutAction(): Promise<void> {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect('/');
}

export async function deleteAccountAction(confirmUsername: string): Promise<ActionResult> {
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('unauthorized', 'Please sign in to continue.');
    if (z.string().parse(confirmUsername).trim().toLowerCase() !== viewer.username.toLowerCase()) {
      throw new AppError('invalid', 'Type your username exactly to confirm.');
    }
    await deleteAccount(viewer);
    const supabase = await supabaseServer();
    await supabase.auth.signOut().catch(() => {});
    return { ok: true };
  } catch (e) { return toActionError(e); }
}
