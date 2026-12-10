'use server';

import type { ReportInput } from '@/lib/validation/social';
import { getViewer } from '@/server/auth/viewer';
import { AppError, toActionError, type ActionResult } from '@/server/errors';
import { clientIp } from '@/server/rate-limit';
import { createAppeal, createReport } from '@/server/services/governance';

export async function reportAction(raw: ReportInput): Promise<ActionResult<{ id: string }>> {
  try {
    const viewer = await getViewer();
    return { ok: true, data: await createReport(viewer, raw, await clientIp()) };
  } catch (e) { return toActionError(e); }
}

export async function appealAction(raw: { moderationActionId?: number | string; message: string }): Promise<ActionResult> {
  try {
    // Suspended members must still be able to appeal, so this only requires sign-in.
    const viewer = await getViewer();
    if (!viewer) throw new AppError('unauthorized', 'Please sign in to continue.');
    await createAppeal(viewer, raw);
    return { ok: true };
  } catch (e) { return toActionError(e); }
}
