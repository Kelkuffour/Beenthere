import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/server/auth/viewer';
import { listPhotos } from '@/server/services/places';
import { uuid, slug } from '@/lib/validation/common';
import { enforceRateLimit, clientIp } from '@/server/rate-limit';
import { AppError } from '@/server/errors';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const sp = req.nextUrl.searchParams;
  const category = sp.get('category');
  const viewer = await getViewer();
  try {
    await enforceRateLimit('read', viewer?.id ?? await clientIp());
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: 429 });
    throw e;
  }
  const data = await listPhotos(viewer?.id ?? null, id, {
    category: category && slug.safeParse(category).success ? category : undefined,
    sort: sp.get('sort') === 'helpful' ? 'helpful' : 'recent',
    cursor: sp.get('cursor'),
  });
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}
