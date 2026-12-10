import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextResponse } from 'next/server';
import { LOCAL_MEDIA_ROOT } from '@/server/storage';
import { env } from '@/server/env';

const SEGMENT = /^[a-z0-9][a-z0-9_.-]*$/;

/** Serves processed images from local disk (development / self-hosting with STORAGE_DRIVER=local). */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (env().STORAGE_DRIVER !== 'local') return new NextResponse('Not found', { status: 404 });
  const { path } = await params;
  if (!path.length || path.some((s) => !SEGMENT.test(s) || s.includes('..')) || !path.at(-1)!.endsWith('.webp')) {
    return new NextResponse('Not found', { status: 404 });
  }
  try {
    const data = await readFile(join(LOCAL_MEDIA_ROOT, ...path));
    return new NextResponse(new Uint8Array(data), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }
}
