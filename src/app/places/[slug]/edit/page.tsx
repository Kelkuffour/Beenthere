import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireViewerPage } from '@/server/auth/viewer';
import { getPlaceBasics } from '@/server/services/places';
import { getReference } from '@/server/services/reference';
import { PlaceContext } from '@/components/forms/place-context';
import { Notice } from '@/components/ui/misc';
import { SuggestEditForm } from './suggest-edit-form';

export const metadata: Metadata = { title: 'Suggest an edit', robots: { index: false } };

export default async function SuggestEditPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await requireViewerPage(`/places/${slug}/edit`);
  const place = await getPlaceBasics(viewer.id, slug);
  if (!place) notFound();
  const ref = await getReference();
  return (
    <div className="wrap py-8 md:py-12">
      <PlaceContext {...place} title="Suggest an edit" intro="Places change. Fix what’s wrong or missing; a moderator reviews every suggestion before it goes live." />
      {viewer.suspendedUntil ? <Notice tone="warning">Your account can’t contribute right now.</Notice> : (
        <SuggestEditForm current={place} categories={ref.categories.map((c) => ({ slug: c.slug, name: c.name }))} facilities={ref.facilities} />
      )}
    </div>
  );
}
