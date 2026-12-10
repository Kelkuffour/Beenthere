'use server';

import type { ReportInput } from '@/lib/validation/social';
import { getViewer, requireContributor } from '@/server/auth/viewer';
import { toActionError, type ActionResult } from '@/server/errors';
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
    const viewer = await requireContributor().catch(async () => {
      // Suspended members must still be able to appeal.
      const v = await getViewer();
      if (!v) throw new Error('unauthorized');
      return v;
    });
    await createAppeal(viewer, raw);
    return { ok: true };
  } catch (e) { return toActionError(e); }
}
