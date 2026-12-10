import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/server/auth/viewer';
import { suggest } from '@/server/services/discovery';
import { slug } from '@/lib/validation/common';
import { enforceRateLimit, clientIp } from '@/server/rate-limit';
import { AppError } from '@/server/errors';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80);
  const city = req.nextUrl.searchParams.get('city');
  if (q.length < 2) return NextResponse.json({ places: [], areas: [] });
  const viewer = await getViewer();
  try {
    await enforceRateLimit('read', viewer?.id ?? await clientIp());
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: 429 });
    throw e;
  }
  const data = await suggest(viewer?.id ?? null, q, city && slug.safeParse(city).success ? city : undefined);
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, max-age=30' } });
}
