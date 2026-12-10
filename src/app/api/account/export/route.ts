import { NextResponse } from 'next/server';
import { getViewer } from '@/server/auth/viewer';
import { exportAccountData } from '@/server/services/account';
import { enforceRateLimit } from '@/server/rate-limit';
import { AppError } from '@/server/errors';

/** Download everything we hold about the signed-in person as JSON. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    await enforceRateLimit('export', viewer.id);
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: 429 });
    throw e;
  }
  const data = await exportAccountData(viewer);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="beenthere-${viewer.username}-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
