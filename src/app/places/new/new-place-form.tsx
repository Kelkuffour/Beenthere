'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import Link from 'next/link';
import { checkDuplicatesAction, createLocationAction } from '@/app/actions/contributions';
import { locationCreateSchema, type Day } from '@/lib/validation/location';
import { zodFieldErrors } from '@/lib/validation/field-errors';
import { todayIso } from '@/lib/domain/dates';
import { Field, Input, Select, Textarea, Checkbox, FormError, describedBy } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { PhotoUploader, uploadedPayload, uploadsBusy, type UploadedPhoto } from '@/components/upload/photo-uploader';
import { LocationPicker } from '@/components/forms/location-picker';
import { HoursEditor } from '@/components/forms/hours-editor';
import { CandidateList, type CandidateItem } from '@/components/forms/candidate-list';

interface CityOpt { slug: string; name: string; lat: number; lng: number; zoom: number; areas: string[] }
interface Opt { slug: string; name: string }

type Values = {
  name: string; categorySlug: string; citySlug: string; area: string; address: string;
  description: string; website: string; phone: string; contactEmail: string; priceLevel: string;
  firstNote: string; visitDate: string; rightsConfirmed: boolean;
};

const PRICE_LEVELS = [['1', 'Inexpensive'], ['2', 'Moderate'], ['3', 'Pricey'], ['4', 'Very pricey']] as const;

export function NewPlaceForm({ cities, categories, facilities, photoCategories, initial }: {
  cities: CityOpt[]; categories: Opt[]; facilities: Opt[]; photoCategories: Opt[];
  initial: { name?: string; citySlug?: string; categorySlug?: string };
}) {
  const router = useRouter();
  const { register, handleSubmit, control, setError, clearErrors, formState: { errors } } = useForm<Values>({
    defaultValues: {
      name: initial.name ?? '', categorySlug: initial.categorySlug ?? '', citySlug: initial.citySlug ?? cities[0]?.slug ?? '',
      area: '', address: '', description: '', website: '', phone: '', contactEmail: '', priceLevel: '',
      firstNote: '', visitDate: todayIso(), rightsConfirmed: false,
    },
  });
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [hours, setHours] = useState<Partial<Record<Day, string>>>({});
  const [facilitySet, setFacilitySet] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [matches, setMatches] = useState<CandidateItem[]>([]);
  const [checking, setChecking] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<CandidateItem | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [sentForReview, setSentForReview] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [name, categorySlug, citySlug, area, address] = useWatch({ control, name: ['name', 'categorySlug', 'citySlug', 'area', 'address'] });
  const city = useMemo(() => cities.find((c) => c.slug === citySlug) ?? cities[0]!, [cities, citySlug]);

  // Live duplicate check as the key facts settle.
  const seq = useRef(0);
  useEffect(() => {
    if (!point || name.trim().length < 2 || !categorySlug || !citySlug) return;
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setChecking(true);
      const res = await checkDuplicatesAction({ name, categorySlug, citySlug, area: area || undefined, address: address || undefined, lat: point.lat, lng: point.lng });
      if (id !== seq.current) return;
      setChecking(false);
      if (res.ok) {
        setMatches(res.data.matches as CandidateItem[]);
        setBlocked(null);
        setNeedsConfirm(false);
      }
    }, 600);
    return () => clearTimeout(t);
  }, [name, categorySlug, citySlug, area, address, point]);

  // Matches only apply while the key facts are filled in.
  const ready = Boolean(point && name.trim().length >= 2 && categorySlug && citySlug);
  const shown = ready ? matches : [];
  const same = shown.find((m) => m.verdict === 'same') ?? blocked;
  const likely = shown.filter((m) => m.verdict === 'likely');
  const undecided = likely.filter((m) => !dismissed.has(m.id));

  const submit = (values: Values, requestReview = false) => {
    setFormError(null);
    clearErrors();
    const payload = {
      ...values,
      lat: point?.lat, lng: point?.lng,
      priceLevel: values.priceLevel || undefined,
      openingHours: Object.keys(hours).length ? hours : undefined,
      facilities: [...facilitySet],
      photos: uploadedPayload(photos),
      dismissedCandidateIds: [...dismissed],
      requestReview,
      reviewNote: requestReview ? reviewNote : undefined,
    };
    const parsed = locationCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const fe = zodFieldErrors(parsed.error.issues);
      for (const [k, msg] of Object.entries(fe)) setError(k as keyof Values, { message: msg });
      if (fe.lat || fe.lng) setPinError('Tap the map to pin the place.');
      setFormError(fe.lat || fe.lng ? 'Pin the place on the map.' : fe.photos ?? 'Please check the highlighted fields.');
      return;
    }
    startTransition(async () => {
      const res = await createLocationAction(payload as Parameters<typeof createLocationAction>[0]);
      if (!res.ok) {
        for (const [k, msg] of Object.entries(res.fieldErrors ?? {})) setError(k as keyof Values, { message: msg });
        setFormError(res.error);
        return;
      }
      const r = res.data;
      if (r.status === 'created') { router.push(`/places/${r.slug}?added=1`); return; }
      if (r.status === 'sent_to_review') { setSentForReview(true); window.scrollTo({ top: 0 }); return; }
      if (r.status === 'duplicate') { setBlocked(r.match as CandidateItem); setMatches(r.matches as CandidateItem[]); }
      if (r.status === 'needs_confirmation') { setMatches((m) => [...m.filter((x) => x.verdict === 'same'), ...(r.matches as CandidateItem[])]); setNeedsConfirm(true); }
      document.getElementById('matches')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  if (sentForReview) {
    return (
      <div className="max-w-xl space-y-4">
        <Notice tone="success">Thanks. Your place has been sent to a moderator together with your photos. We’ll publish it if it turns out to be a different place, and you can see the outcome under Settings → Moderation notices.</Notice>
        <Link href="/" className="link">Back to discovering</Link>
      </div>
    );
  }

  const busy = uploadsBusy(photos);
  const err = (k: keyof Values) => errors[k]?.message;

  return (
    <form noValidate onSubmit={handleSubmit((v) => submit(v))} className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-14">
      <div className="space-y-8">
        <section aria-labelledby="s-basics" className="space-y-5">
          <h2 id="s-basics" className="display-sm">The place</h2>
          <Field label="Name" htmlFor="name" error={err('name')} hint="As it appears on the sign. Leave the area out unless it’s part of the name.">
            <Input id="name" autoComplete="off" {...register('name')} aria-invalid={!!err('name')} aria-describedby={describedBy('name', { hint: 1, error: err('name') })} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Category" htmlFor="categorySlug" error={err('categorySlug')}>
              <Select id="categorySlug" {...register('categorySlug')} aria-invalid={!!err('categorySlug')}>
                <option value="">Choose…</option>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="City" htmlFor="citySlug" error={err('citySlug')}>
              <Select id="citySlug" {...register('citySlug')}>
                {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Neighbourhood or area" htmlFor="area" error={err('area')} hint="Pick one from the list or type a new one.">
            <Input id="area" list="area-options" autoComplete="off" {...register('area')} aria-invalid={!!err('area')} aria-describedby={describedBy('area', { hint: 1, error: err('area') })} />
            <datalist id="area-options">{city.areas.map((a) => <option key={a} value={a} />)}</datalist>
          </Field>
          <Field label="Street or landmark" htmlFor="address" optional error={err('address')} hint="e.g. “Oxford Street, opposite the Koala”">
            <Input id="address" {...register('address')} aria-describedby={describedBy('address', { hint: 1, error: err('address') })} />
          </Field>
          <LocationPicker key={city.slug} center={city} value={point} onChange={(p) => { setPoint(p); setPinError(null); }} error={pinError ?? undefined} />
        </section>

        <section id="matches" aria-live="polite" aria-labelledby="s-matches" className="space-y-3">
          {checking ? <p className="meta">Checking for places that already exist nearby…</p> : null}
          {same ? (
            <div className="reveal space-y-3 rounded-panel bg-accent-wash/60 p-4 md:p-5">
              <h2 id="s-matches" className="display-sm">This place is already on BeenThere</h2>
              <p className="text-sm text-ink-soft">One profile per place keeps everything in one spot. Add your photos and review to the existing profile instead. If it’s a different branch, move the pin to its exact entrance.</p>
              <CandidateList items={[same]} />
              <details className="text-sm">
                <summary className="cursor-pointer text-ink-soft">I’m sure this is a different place</summary>
                <div className="mt-3 space-y-3">
                  <Field label="Tell a moderator how it’s different" htmlFor="reviewNote" hint="For example: a different branch on the same street.">
                    <Textarea id="reviewNote" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} maxLength={1000} />
                  </Field>
                  <Button type="button" variant="secondary" pending={pending} disabled={busy || reviewNote.trim().length < 10}
                    onClick={handleSubmit((v) => submit(v, true))}>Send for review</Button>
                </div>
              </details>
            </div>
          ) : likely.length > 0 ? (
            <div className={`reveal space-y-3 rounded-panel p-4 md:p-5 ${needsConfirm && undecided.length ? 'bg-[#f8f1e4]' : 'bg-sunken'}`}>
              <h2 id="s-matches" className="display-sm">Is it one of these?</h2>
              <p className="text-sm text-ink-soft">
                {undecided.length
                  ? 'We found similar places nearby. If yours is one of them, add your photos there. Otherwise mark each as “not the same place”.'
                  : 'Thanks. You’ve confirmed your place is different from these.'}
              </p>
              <CandidateList items={likely} dismissed={dismissed}
                onDismiss={(id) => setDismissed((s) => new Set(s).add(id))}
                onUndo={(id) => setDismissed((s) => { const n = new Set(s); n.delete(id); return n; })} />
            </div>
          ) : null}
        </section>

        <section aria-labelledby="s-photos" className="space-y-4">
          <h2 id="s-photos" className="display-sm">Your photos</h2>
          <p className="text-sm text-ink-soft">At least one photo you took yourself. Show the entrance or sign first so others can find it.</p>
          <PhotoUploader value={photos} onChange={setPhotos} categories={photoCategories} defaultCategory="exterior" label="Add photos" />
          <Checkbox {...register('rightsConfirmed')} label="These are my own photos, or I have permission to share them."
            hint="Location data is removed from every photo before it’s stored." />
          {err('rightsConfirmed') ? <p role="alert" className="text-xs text-danger">{err('rightsConfirmed')}</p> : null}
        </section>
      </div>

      <div className="space-y-8">
        <section aria-labelledby="s-visit" className="space-y-5">
          <h2 id="s-visit" className="display-sm">Your visit</h2>
          <Field label="A first note" htmlFor="firstNote" optional error={err('firstNote')} hint="What should someone know before going?">
            <Textarea id="firstNote" maxLength={2000} {...register('firstNote')} />
          </Field>
          <Field label="When did you go?" htmlFor="visitDate" error={err('visitDate')}>
            <Input id="visitDate" type="date" max={todayIso()} {...register('visitDate')} />
          </Field>
        </section>

        <details className="group border-t border-line pt-5" open={Boolean(err('website') || err('phone') || err('contactEmail'))}>
          <summary className="flex cursor-pointer list-none items-baseline justify-between">
            <span className="display-sm">More details</span>
            <span className="meta group-open:hidden">Optional</span>
          </summary>
          <div className="mt-5 space-y-5">
            <Field label="Description" htmlFor="description" optional error={err('description')}>
              <Textarea id="description" maxLength={1000} {...register('description')} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Website" htmlFor="website" optional error={err('website')}>
                <Input id="website" inputMode="url" {...register('website')} />
              </Field>
              <Field label="Phone" htmlFor="phone" optional error={err('phone')}>
                <Input id="phone" type="tel" inputMode="tel" {...register('phone')} />
              </Field>
            </div>
            <Field label="Public contact email" htmlFor="contactEmail" optional error={err('contactEmail')}>
              <Input id="contactEmail" type="email" {...register('contactEmail')} />
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Price range <span className="font-normal text-ink-muted">optional</span></legend>
              <div className="flex flex-wrap gap-2">
                {PRICE_LEVELS.map(([v, label]) => (
                  <label key={v} className="cursor-pointer">
                    <input type="radio" value={v} {...register('priceLevel')} className="peer sr-only" />
                    <span className="inline-flex h-9 items-center rounded-control border border-line bg-surface px-3 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-canvas peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <HoursEditor value={hours} onChange={setHours} />
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Facilities <span className="font-normal text-ink-muted">optional</span></legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {facilities.map((f) => (
                  <Checkbox key={f.slug} label={f.name} checked={facilitySet.has(f.slug)}
                    onChange={(e) => setFacilitySet((s) => { const n = new Set(s); if (e.target.checked) n.add(f.slug); else n.delete(f.slug); return n; })} />
                ))}
              </div>
            </fieldset>
          </div>
        </details>

        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-10 space-y-3 border-t border-line bg-canvas py-4 md:static md:bg-transparent">
          <FormError message={formError} />
          {same ? <p className="text-sm text-ink-soft">This place already exists. Add your photos to it instead.</p> : null}
          <Button type="submit" size="lg" className="w-full" pending={pending}
            disabled={pending || busy || Boolean(same) || (likely.length > 0 && undecided.length > 0 && needsConfirm)}>
            {busy ? 'Waiting for photos…' : 'Add this place'}
          </Button>
          <p className="meta">You’ll be credited as the first to add it. That’s a thank-you, not ownership: anyone can suggest edits.</p>
        </div>
      </div>
    </form>
  );
}
