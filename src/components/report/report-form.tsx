'use client';

import { useState, useTransition } from 'react';
import { reportAction } from '@/app/actions/governance';
import { REPORT_REASONS, reportSchema, type ReportReason, type ReportTarget } from '@/lib/validation/social';
import { zodFieldErrors } from '@/lib/validation/field-errors';
import { Field, Input, Textarea, FormError } from '../ui/field';
import { Button } from '../ui/button';
import { Notice } from '../ui/misc';

const BY_TARGET: Record<ReportTarget, ReportReason[]> = {
  location: ['incorrect_info', 'duplicate', 'closed', 'spam', 'inappropriate', 'other'],
  photo: ['stolen_image', 'copyright', 'privacy', 'inappropriate', 'promotional', 'spam', 'other'],
  post: ['fake_review', 'promotional', 'harassment', 'inappropriate', 'privacy', 'spam', 'other'],
  profile: ['spam', 'harassment', 'inappropriate', 'other'],
  collection: ['spam', 'inappropriate', 'other'],
};

export function ReportForm({ targetType, targetId, signedIn }: { targetType: ReportTarget; targetId: string; signedIn: boolean }) {
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [contactEmail, setEmail] = useState('');
  const [duplicateOfSlug, setDup] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  if (done) return <Notice tone="success">Thanks. A moderator will look at this. {signedIn ? 'You can follow the outcome under Settings → Moderation notices.' : 'If you left an email, we’ll reply there.'}</Notice>;

  return (
    <form noValidate className="max-w-xl space-y-6" onSubmit={(e) => {
      e.preventDefault();
      const payload = { targetType, targetId, reason: reason || undefined, details, contactEmail: signedIn ? undefined : contactEmail, duplicateOfSlug };
      const parsed = reportSchema.safeParse(payload);
      if (!parsed.success) { setErrors(zodFieldErrors(parsed.error.issues)); return; }
      if (!signedIn && !contactEmail) { setErrors({ contactEmail: 'Add an email so we can follow up (it isn’t shown publicly)' }); return; }
      setErrors({});
      start(async () => {
        const res = await reportAction(parsed.data);
        if (!res.ok) { setError(res.error); setErrors(res.fieldErrors ?? {}); return; }
        setDone(true);
      });
    }}>
      <fieldset>
        <legend className="mb-3 text-sm font-medium">What’s wrong?</legend>
        <div className="space-y-2">
          {BY_TARGET[targetType].map((r) => (
            <label key={r} className="flex cursor-pointer items-center gap-3 text-sm">
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-4 accent-laterite" />
              {REPORT_REASONS[r]}
            </label>
          ))}
        </div>
        {errors.reason ? <p role="alert" className="mt-2 text-xs text-danger">Choose a reason</p> : null}
      </fieldset>
      {reason === 'duplicate' ? (
        <Field label="Link or name of the original place" htmlFor="dup" optional><Input id="dup" value={duplicateOfSlug} onChange={(e) => setDup(e.target.value)} /></Field>
      ) : null}
      <Field label="Details" htmlFor="details" error={errors.details}
        hint={reason === 'copyright' ? 'Identify your original work and how you own it. Include where it was first published if you can.' : reason === 'privacy' ? 'Tell us what information is exposed and how it relates to you.' : 'Anything that helps a moderator decide.'}
        optional={!['copyright', 'privacy', 'stolen_image', 'other'].includes(reason)}>
        <Textarea id="details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} />
      </Field>
      {!signedIn ? (
        <Field label="Your email" htmlFor="email" error={errors.contactEmail} hint="Only moderators see it. Needed so we can follow up.">
          <Input id="email" type="email" value={contactEmail} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      ) : null}
      <FormError message={error} />
      <Button type="submit" pending={pending}>Send report</Button>
    </form>
  );
}
