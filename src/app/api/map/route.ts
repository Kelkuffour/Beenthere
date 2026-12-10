import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getViewer } from '@/server/auth/viewer';
import { mapPins } from '@/server/services/discovery';
import { slug } from '@/lib/validation/common';
import { enforceRateLimit, clientIp } from '@/server/rate-limit';
import { AppError } from '@/server/errors';

const bboxSchema = z.string().transform((s) => s.split(',').map(Number)).pipe(
  z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().min(-90).max(90)])
    .refine(([w, s, e, n]) => e > w && n > s && e - w <= 2 && n - s <= 2, 'Zoom in further'),
);

export async function GET(req: NextRequest) {
  const bbox = bboxSchema.safeParse(req.nextUrl.searchParams.get('bbox') ?? '');
  if (!bbox.success) return NextResponse.json({ error: 'Zoom in to see places.' }, { status: 400 });
  const cat = req.nextUrl.searchParams.get('category');
  const viewer = await getViewer();
  try {
    await enforceRateLimit('read', viewer?.id ?? await clientIp());
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: 429 });
    throw e;
  }
  const pins = await mapPins(viewer?.id ?? null, bbox.data as [number, number, number, number], cat && slug.safeParse(cat).success ? cat : undefined);
  return NextResponse.json({ pins }, { headers: { 'Cache-Control': 'private, max-age=30' } });
}
