import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireViewerPage } from '@/server/auth/viewer';
import { getPlaceBasics } from '@/server/services/places';
import { getReference } from '@/server/services/reference';
import { PlaceContext } from '@/components/forms/place-context';
import { Notice } from '@/components/ui/misc';
import { PhotoPostForm } from './photo-post-form';

export const metadata: Metadata = { title: 'Add photos', robots: { index: false } };

export default async function AddPhotosPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await requireViewerPage(`/places/${slug}/photos/new`);
  const place = await getPlaceBasics(viewer.id, slug);
  if (!place) notFound();
  const ref = await getReference();
  return (
    <div className="wrap py-8 md:py-12">
      <PlaceContext {...place} title="Add photos" intro="Recent, honest photos help people decide. Up to 10 at a time." />
      {viewer.suspendedUntil ? <Notice tone="warning">Your account can’t contribute right now.</Notice> : <PhotoPostForm locationId={place.id} photoCategories={ref.photoCategories} />}
    </div>
  );
}
