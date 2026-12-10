import { NextResponse } from 'next/server';
import { getViewer } from '@/server/auth/viewer';
import { env } from '@/server/env';
import { toActionError } from '@/server/errors';
import { isSameOrigin } from '@/server/request';
import { handlePhotoUpload } from '@/server/services/uploads';

export const runtime = 'nodejs';

/** One photo per request (keeps each body small and lets the client show progress). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Cross-site request refused.' }, { status: 403 });
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: 'Please sign in to upload photos.' }, { status: 401 });
  if (viewer.suspendedUntil) return NextResponse.json({ error: 'Your account is suspended from contributing right now.' }, { status: 403 });

  const max = env().UPLOAD_MAX_BYTES;
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > max + 64 * 1024) return NextResponse.json({ error: 'That photo is too large.' }, { status: 413 });

  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get('file');
    file = f instanceof File ? f : null;
  } catch {
    return NextResponse.json({ error: 'Upload could not be read.' }, { status: 400 });
  }
  if (!file) return NextResponse.json({ error: 'No file received.' }, { status: 400 });

  try {
    const result = await handlePhotoUpload(viewer, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json(result, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const e = toActionError(err);
    const status = { unauthorized: 401, forbidden: 403, not_found: 404, invalid: 422, rate_limited: 429, conflict: 409, unavailable: 500 }[e.code];
    return NextResponse.json({ error: e.error }, { status });
  }
}
