'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { reviewAction, updateReviewAction } from '@/app/actions/contributions';
import { reviewSchema, reviewUpdateSchema } from '@/lib/validation/contribution';
import { zodFieldErrors } from '@/lib/validation/field-errors';
import { todayIso } from '@/lib/domain/dates';
import { Field, Input, Textarea, Checkbox, FormError } from '../ui/field';
import { Button } from '../ui/button';
import { PhotoUploader, uploadedPayload, uploadsBusy, type UploadedPhoto } from '../upload/photo-uploader';
import { SpendingFields, spendingPayload, type SpendingValue } from './spending-fields';
import { RatingInput, YesNo } from './rating-input';

export interface ReviewInitial {
  postId?: string; rating: number | null; body: string; visitDate: string; wouldRecommend: boolean | null; wouldReturn: boolean | null;
  subRatings: Record<string, number>; spending: SpendingValue;
}

export function ReviewForm({ locationId, dimensions, photoCategories, initial, repeatVisit }: {
  locationId: string; dimensions: { slug: string; name: string }[]; photoCategories?: { slug: string; name: string }[];
  initial?: ReviewInitial; repeatVisit?: boolean;
}) {
  const router = useRouter();
  const editing = Boolean(initial?.postId);
  const [rating, setRating] = useState<number | null>(initial?.rating ?? null);
  const [body, setBody] = useState(initial?.body ?? '');
  const [visitDate, setVisitDate] = useState(initial?.visitDate ?? todayIso());
  const [rec, setRec] = useState<boolean | null>(initial?.wouldRecommend ?? null);
  const [ret, setRet] = useState<boolean | null>(initial?.wouldReturn ?? null);
  const [sub, setSub] = useState<Record<string, number>>(initial?.subRatings ?? {});
  const [spending, setSpending] = useState<SpendingValue>(initial?.spending ?? { amount: '', partySize: '1' });
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [rights, setRights] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = uploadsBusy(photos);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const common = { rating: rating ?? undefined, body, visitDate, wouldRecommend: rec, wouldReturn: ret, subRatings: sub };
    const payload = editing
      ? { ...common, postId: initial!.postId!, spending: spendingPayload(spending) ?? null }
      : { ...common, locationId, spending: spendingPayload(spending), photos: uploadedPayload(photos), rightsConfirmed: rights };
    const parsed = (editing ? reviewUpdateSchema : reviewSchema).safeParse(payload);
    if (!parsed.success) { setErrors(zodFieldErrors(parsed.error.issues)); setFormError('Please check the highlighted fields.'); return; }
    setErrors({}); setFormError(null);
    start(async () => {
      const res = editing
        ? await updateReviewAction(payload as Parameters<typeof updateReviewAction>[0])
        : await reviewAction(payload as Parameters<typeof reviewAction>[0]);
      if (!res.ok) { setErrors(res.fieldErrors ?? {}); setFormError(res.error); return; }
      router.push(`/places/${res.data.slug}?reviewed=1#experiences`);
    });
  };

  const words = body.trim().length;
  return (
    <form noValidate onSubmit={submit} className="max-w-2xl space-y-7">
      {repeatVisit ? <p className="rounded-control bg-sunken px-3.5 py-2.5 text-sm text-ink-soft">You’ve reviewed this place before. A new review records another visit; only your latest review counts towards the overall rating.</p> : null}
      <RatingInput name="rating" label="Overall" value={rating} onChange={setRating} error={errors.rating} />
      <Field label="Your review" htmlFor="body" error={errors.body} hint="What was it like? What did you order or do, and would you tell a friend to go? At least 40 characters.">
        <Textarea id="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} className="min-h-44" aria-invalid={!!errors.body} />
      </Field>
      <p className="meta -mt-5 text-right">{words}/4000</p>
      <Field label="When did you go?" htmlFor="visitDate" error={errors.visitDate}>
        <Input id="visitDate" type="date" max={todayIso()} value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="max-w-56" />
      </Field>
      {dimensions.length ? (
        <div className="space-y-4 border-t border-line pt-6">
          <p className="text-sm font-medium">The details <span className="font-normal text-ink-muted">optional</span></p>
          <div className="grid gap-5 sm:grid-cols-2">
            {dimensions.map((d) => (
              <RatingInput key={d.slug} name={`sub-${d.slug}`} label={d.name} size="sm" value={sub[d.slug] ?? null}
                onChange={(v) => setSub((s) => ({ ...s, [d.slug]: v }))} />
            ))}
          </div>
        </div>
      ) : null}
      <div className="grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
        <YesNo name="rec" label="Would you recommend it?" value={rec} onChange={setRec} />
        <YesNo name="ret" label="Would you go back?" value={ret} onChange={setRet} />
      </div>
      <div className="border-t border-line pt-6">
        <SpendingFields value={spending} onChange={setSpending} errors={{ amount: errors['spending.amount'], partySize: errors['spending.partySize'] }} />
      </div>
      {!editing && photoCategories ? (
        <div className="space-y-4 border-t border-line pt-6">
          <PhotoUploader value={photos} onChange={setPhotos} categories={photoCategories} label="Add photos (optional)" />
          {photos.length ? <Checkbox checked={rights} onChange={(e) => setRights(e.target.checked)} label="These are my own photos, or I have permission to share them." /> : null}
          {errors.rightsConfirmed ? <p role="alert" className="text-xs text-danger">{errors.rightsConfirmed}</p> : null}
        </div>
      ) : null}
      <FormError message={formError} />
      <Button type="submit" size="lg" pending={pending} disabled={pending || busy}>{editing ? 'Save changes' : 'Post review'}</Button>
    </form>
  );
}
