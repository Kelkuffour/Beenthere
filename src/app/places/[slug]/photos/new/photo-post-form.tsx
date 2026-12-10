'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { photoPostAction } from '@/app/actions/contributions';
import { photoPostSchema } from '@/lib/validation/contribution';
import { zodFieldErrors } from '@/lib/validation/field-errors';
import { todayIso } from '@/lib/domain/dates';
import { Field, Input, Textarea, Checkbox, FormError } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { PhotoUploader, uploadedPayload, uploadsBusy, type UploadedPhoto } from '@/components/upload/photo-uploader';
import { SpendingFields, spendingPayload, type SpendingValue } from '@/components/forms/spending-fields';

export function PhotoPostForm({ locationId, photoCategories }: { locationId: string; photoCategories: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [body, setBody] = useState('');
  const [visitDate, setVisitDate] = useState(todayIso());
  const [spending, setSpending] = useState<SpendingValue>({ amount: '', partySize: '1' });
  const [rights, setRights] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = uploadsBusy(photos);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { locationId, photos: uploadedPayload(photos), body, visitDate, spending: spendingPayload(spending), rightsConfirmed: rights };
    const parsed = photoPostSchema.safeParse(payload);
    if (!parsed.success) { setErrors(zodFieldErrors(parsed.error.issues)); setFormError('Please check the highlighted fields.'); return; }
    setErrors({}); setFormError(null);
    start(async () => {
      const res = await photoPostAction(payload as Parameters<typeof photoPostAction>[0]);
      if (!res.ok) { setErrors(res.fieldErrors ?? {}); setFormError(res.error); return; }
      router.push(`/places/${res.data.slug}?posted=1#experiences`);
    });
  };

  return (
    <form noValidate onSubmit={submit} className="max-w-2xl space-y-7">
      <PhotoUploader value={photos} onChange={setPhotos} categories={photoCategories} />
      {errors.photos ? <p role="alert" className="text-xs text-danger">{errors.photos}</p> : null}
      <Field label="Caption for the visit" htmlFor="body" optional error={errors.body} hint="What were you there for? What stood out?">
        <Textarea id="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} />
      </Field>
      <Field label="When did you go?" htmlFor="visitDate" error={errors.visitDate}>
        <Input id="visitDate" type="date" max={todayIso()} value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="max-w-56" />
      </Field>
      <SpendingFields value={spending} onChange={setSpending} errors={{ amount: errors['spending.amount'], partySize: errors['spending.partySize'] }} />
      <div>
        <Checkbox checked={rights} onChange={(e) => setRights(e.target.checked)} label="These are my own photos, or I have permission to share them."
          hint="Location data is removed before photos are stored. Photos of people should be ones they’d be comfortable with." />
        {errors.rightsConfirmed ? <p role="alert" className="mt-1 text-xs text-danger">{errors.rightsConfirmed}</p> : null}
      </div>
      <FormError message={formError} />
      <Button type="submit" size="lg" pending={pending} disabled={pending || busy || photos.length === 0}>{busy ? 'Waiting for uploads…' : 'Post photos'}</Button>
    </form>
  );
}
