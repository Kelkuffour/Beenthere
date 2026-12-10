import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireViewerPage } from '@/server/auth/viewer';
import { getPlaceBasics } from '@/server/services/places';
import { getReference } from '@/server/services/reference';
import { asUser } from '@/server/db/client';
import { PlaceContext } from '@/components/forms/place-context';
import { ReviewForm } from '@/components/forms/review-form';
import { Notice } from '@/components/ui/misc';

export const metadata: Metadata = { title: 'Write a review', robots: { index: false } };

export default async function ReviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await requireViewerPage(`/places/${slug}/review`);
  const place = await getPlaceBasics(viewer.id, slug);
  if (!place) notFound();
  const ref = await getReference();
  const category = ref.categories.find((c) => c.id === place.categoryId);
  const repeat = await asUser(viewer.id, async (tx) => {
    const [r] = await tx<{ n: number }[]>`select count(*)::int as n from posts where location_id = ${place.id} and user_id = ${viewer.id} and kind = 'review' and status = 'active'`;
    return (r?.n ?? 0) > 0;
  });
  return (
    <div className="wrap py-8 md:py-12">
      <PlaceContext {...place} title="Write a review" intro="Describe your own visit. Honest and specific beats glowing." />
      {viewer.suspendedUntil ? <Notice tone="warning">Your account can’t contribute right now.</Notice> : (
        <ReviewForm locationId={place.id} dimensions={category?.dimensions ?? []} photoCategories={ref.photoCategories} repeatVisit={repeat} />
      )}
    </div>
  );
}
