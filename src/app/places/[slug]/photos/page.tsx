import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { getViewer } from '@/server/auth/viewer';
import { getPlaceBySlug, listPhotos } from '@/server/services/places';
import { getReference } from '@/server/services/reference';
import { firstParam } from '@/lib/validation/discovery';
import { Chip, EmptyState } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/button';
import { Gallery } from '@/components/gallery/gallery';
import { IconArrowLeft, IconCamera } from '@/components/icons';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const lookup = await getPlaceBySlug(null, slug);
  if (lookup.kind !== 'found') return { title: 'Photos', robots: { index: false } };
  const p = lookup.place;
  return {
    title: `Photos of ${p.name}, ${p.area}`,
    description: `${p.photoCount} community photos of ${p.name} in ${p.area}, ${p.city}.`,
    alternates: { canonical: `/places/${p.slug}/photos` },
  };
}

export default async function PhotosPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const viewer = await getViewer();
  const lookup = await getPlaceBySlug(viewer?.id ?? null, slug);
  if (lookup.kind === 'redirect') permanentRedirect(`/places/${lookup.slug}/photos`);
  if (lookup.kind === 'missing') notFound();
  const place = lookup.place;
  const ref = await getReference();
  const categoryNames = Object.fromEntries(ref.photoCategories.map((c) => [c.slug, c.name]));
  const category = firstParam(sp.category);
  const valid = category && place.photoCategories.some((c) => c.slug === category) ? category : undefined;
  const sort = firstParam(sp.sort) === 'helpful' ? 'helpful' : 'recent';
  const { items, nextCursor } = await listPhotos(viewer?.id ?? null, place.id, { category: valid, sort });
  const q = (o: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries({ category: valid, sort: sort === 'recent' ? undefined : sort, ...o }).filter(([, v]) => v) as [string, string][]).toString();
    return s ? `?${s}` : '';
  };
  const apiQuery = new URLSearchParams(Object.entries({ category: valid, sort }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="wrap py-8 md:py-10">
      <Link href={`/places/${place.slug}`} className="meta inline-flex items-center gap-1 hover:text-ink"><IconArrowLeft size={14} /> {place.name}</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h1 className="display-lg">Photos <span className="text-ink-muted">· {place.photoCount}</span></h1>
        <ButtonLink href={`/places/${place.slug}/photos/new`} variant="secondary" size="sm"><IconCamera size={16} /> Add photos</ButtonLink>
      </div>
      <nav aria-label="Filter photos" className="scroll-row mt-6 flex gap-2 pb-1">
        <Chip href={`/places/${place.slug}/photos${q({ category: undefined })}`} active={!valid}>All</Chip>
        {place.photoCategories.map((c) => (
          <Chip key={c.slug} href={`/places/${place.slug}/photos${q({ category: c.slug })}`} active={valid === c.slug}>{c.name} <span className="text-ink-muted">{c.count}</span></Chip>
        ))}
      </nav>
      <div className="mb-5 mt-3 flex gap-4 text-sm">
        <span className="text-ink-muted">Sort:</span>
        <Link href={`/places/${place.slug}/photos${q({ sort: undefined })}`} aria-current={sort === 'recent' ? 'true' : undefined} className={sort === 'recent' ? 'font-medium underline underline-offset-4' : 'text-ink-soft hover:text-ink'}>Newest</Link>
        <Link href={`/places/${place.slug}/photos${q({ sort: 'helpful' })}`} aria-current={sort === 'helpful' ? 'true' : undefined} className={sort === 'helpful' ? 'font-medium underline underline-offset-4' : 'text-ink-soft hover:text-ink'}>Most helpful</Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="No photos here yet" action={<ButtonLink href={`/places/${place.slug}/photos/new`}>Add the first</ButtonLink>} />
      ) : (
        <Gallery key={apiQuery} placeName={place.name} locationId={place.id} initial={items} nextCursor={nextCursor} query={apiQuery}
          signedIn={Boolean(viewer)} viewerUsername={viewer?.username ?? null} categoryNames={categoryNames} />
      )}
    </div>
  );
}
