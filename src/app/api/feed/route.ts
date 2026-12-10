import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/server/auth/viewer';
import { feedPage } from '@/server/services/feed';
import { parseFeedTab } from '@/lib/feed';
import { enforceRateLimit, clientIp } from '@/server/rate-limit';
import { AppError } from '@/server/errors';

export async function GET(req: NextRequest) {
  const viewer = await getViewer();
  try {
    await enforceRateLimit('read', viewer?.id ?? await clientIp());
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: 429 });
    throw e;
  }
  const tab = parseFeedTab(req.nextUrl.searchParams.get('tab'), Boolean(viewer));
  const cursor = req.nextUrl.searchParams.get('cursor')?.slice(0, 200) ?? null;
  const page = await feedPage(viewer?.id ?? null, tab, cursor);
  return NextResponse.json(page, { headers: { 'Cache-Control': 'private, no-store' } });
}
