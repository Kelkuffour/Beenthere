import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireViewerPage } from '@/server/auth/viewer';
import { getOwnReview } from '@/server/services/posts';
import { getReference } from '@/server/services/reference';
import { uuid } from '@/lib/validation/common';
import { ReviewForm } from '@/components/forms/review-form';
import { DeletePostButton } from '@/components/post/actions';
import { IconArrowLeft } from '@/components/icons';

export const metadata: Metadata = { title: 'Edit review', robots: { index: false } };

export default async function EditReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const viewer = await requireViewerPage(`/reviews/${id}/edit`);
  const review = await getOwnReview(viewer, id);
  if (!review) notFound();
  const ref = await getReference();
  const category = ref.categories.find((c) => c.id === review.category_id);
  return (
    <div className="wrap py-8 md:py-12">
      <header className="mb-8 max-w-2xl">
        <Link href={`/places/${review.slug}`} className="meta inline-flex items-center gap-1 hover:text-ink"><IconArrowLeft size={14} /> {review.name}</Link>
        <h1 className="display-lg mt-3">Edit your review</h1>
      </header>
      <ReviewForm locationId={review.location_id} dimensions={category?.dimensions ?? []}
        initial={{
          postId: review.id, rating: review.rating, body: review.body, visitDate: review.visit_date,
          wouldRecommend: review.would_recommend, wouldReturn: review.would_return, subRatings: review.sub ?? {},
          spending: { amount: review.amount ? String(Number(review.amount)) : '', partySize: String(review.party_size ?? 1) },
        }} />
      <div className="mt-12 max-w-2xl border-t border-line pt-6">
        <p className="mb-3 text-sm text-ink-soft">Deleting removes the review and its photos from the place. This can’t be undone.</p>
        <DeletePostButton postId={review.id} label="Delete this review" goToPlace />
      </div>
    </div>
  );
}
