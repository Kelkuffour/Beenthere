'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireModerator } from '@/server/auth/viewer';
import { AppError, toActionError } from '@/server/errors';
import { approveSubmission } from '@/server/services/locations';
import { locationIdBySlug, moderate } from '@/server/services/governance';
import { safeRedirectPath } from '@/lib/safe-redirect';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function run(requested: string, fn: () => Promise<unknown>) {
  // Only ever return to a moderation page.
  const safe = safeRedirectPath(requested, '/moderation').split('?')[0]!;
  const path = safe.startsWith('/moderation') ? safe : '/moderation';
  let message: string;
  try {
    await fn();
    message = 'Done.';
  } catch (e) {
    message = toActionError(e).error;
  }
  revalidatePath(path);
  redirect(`${path}?msg=${encodeURIComponent(message)}`);
}

export async function moderateContentAction(form: FormData) {
  const mod = await requireModerator();
  await run(str(form, 'back') || '/moderation', () => moderate(mod.id, {
    fn: 'moderate', targetType: str(form, 'targetType'), targetId: str(form, 'targetId'),
    action: str(form, 'action') as 'hide' | 'remove' | 'restore', reason: str(form, 'reason'), reportId: str(form, 'reportId') || undefined,
  }));
}

export async function resolveReportAction(form: FormData) {
  const mod = await requireModerator();
  await run('/moderation', () => moderate(mod.id, { fn: 'resolveReport', reportId: str(form, 'reportId'), status: str(form, 'status') as 'actioned' | 'dismissed', note: str(form, 'note') || 'No action needed' }));
}

export async function reviewEditAction(form: FormData) {
  const mod = await requireModerator();
  await run('/moderation/edits', () => moderate(mod.id, { fn: 'reviewEdit', editId: str(form, 'editId'), approve: str(form, 'decision') === 'approve', note: str(form, 'note') }));
}

export async function mergeAction(form: FormData) {
  const mod = await requireModerator();
  await run('/moderation/duplicates', async () => {
    const source = await locationIdBySlug(str(form, 'source'));
    const target = await locationIdBySlug(str(form, 'target'));
    if (!source || !target) throw new AppError('not_found', 'Both places must exist and be active. Paste their URLs or slugs.');
    await moderate(mod.id, { fn: 'merge', sourceId: source, targetId: target, reason: str(form, 'reason') });
  });
}

export async function submissionAction(form: FormData) {
  const mod = await requireModerator();
  await run('/moderation/duplicates', async () => {
    if (str(form, 'decision') === 'approve') await approveSubmission(mod.id, str(form, 'submissionId'), str(form, 'note') || 'Approved as a separate place');
    else await moderate(mod.id, { fn: 'rejectSubmission', submissionId: str(form, 'submissionId'), note: str(form, 'note') || 'Same place as an existing profile' });
  });
}

export async function suspendAction(form: FormData) {
  const mod = await requireModerator();
  const days = Number(str(form, 'days'));
  const until = days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
  await run('/moderation/users', () => moderate(mod.id, { fn: 'suspend', userId: str(form, 'userId'), until, reason: str(form, 'reason') }));
}

export async function roleAction(form: FormData) {
  const mod = await requireModerator();
  const role = str(form, 'role');
  await run('/moderation/users', () => moderate(mod.id, { fn: 'role', userId: str(form, 'userId'), role: role === 'none' ? null : (role as 'moderator' | 'admin') }));
}

export async function appealDecisionAction(form: FormData) {
  const mod = await requireModerator();
  await run('/moderation/appeals', () => moderate(mod.id, { fn: 'resolveAppeal', appealId: str(form, 'appealId'), status: str(form, 'status') as 'upheld' | 'overturned', note: str(form, 'note') }));
}
