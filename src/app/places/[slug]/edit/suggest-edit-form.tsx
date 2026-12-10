'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { suggestEditAction } from '@/app/actions/contributions';
import { suggestedEditSchema, type Day } from '@/lib/validation/location';
import { zodFieldErrors } from '@/lib/validation/field-errors';
import { Field, Input, Select, Textarea, Checkbox, FormError } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { HoursEditor } from '@/components/forms/hours-editor';
import { LocationPicker } from '@/components/forms/location-picker';

interface Current {
  id: string; slug: string; name: string; categorySlug: string; area: string; address: string | null; description: string | null;
  website: string | null; phone: string | null; contactEmail: string | null; priceLevel: number | null;
  openingHours: Record<string, string> | null; facilities: string[]; lat: number; lng: number;
}

const PRICE = ['', 'Inexpensive', 'Moderate', 'Pricey', 'Very pricey'];

export function SuggestEditForm({ current, categories, facilities }: { current: Current; categories: { slug: string; name: string }[]; facilities: { slug: string; name: string }[] }) {
  const [v, setV] = useState({
    name: current.name, categorySlug: current.categorySlug, area: current.area, address: current.address ?? '',
    description: current.description ?? '', website: current.website ?? '', phone: current.phone ?? '',
    contactEmail: current.contactEmail ?? '', priceLevel: current.priceLevel ? String(current.priceLevel) : '', note: '',
  });
  const [hours, setHours] = useState<Partial<Record<Day, string>>>((current.openingHours ?? {}) as Partial<Record<Day, string>>);
  const [fac, setFac] = useState(new Set(current.facilities));
  const [movePin, setMovePin] = useState(false);
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const changed = <T,>(next: T, prev: T) => (JSON.stringify(next) === JSON.stringify(prev) ? undefined : next);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const sameFac = [...fac].sort().join() === [...current.facilities].sort().join();
    const payload = {
      locationId: current.id,
      name: changed(v.name.trim(), current.name),
      categorySlug: changed(v.categorySlug, current.categorySlug),
      area: changed(v.area.trim(), current.area),
      address: changed(v.address.trim(), current.address ?? ''),
      description: changed(v.description.trim(), current.description ?? ''),
      website: changed(v.website.trim(), current.website ?? ''),
      phone: changed(v.phone.trim(), current.phone ?? ''),
      contactEmail: changed(v.contactEmail.trim(), current.contactEmail ?? ''),
      priceLevel: changed(v.priceLevel, current.priceLevel ? String(current.priceLevel) : ''),
      openingHours: changed(hours, (current.openingHours ?? {}) as Partial<Record<Day, string>>),
      facilities: sameFac ? undefined : [...fac],
      lat: movePin && point ? point.lat : undefined,
      lng: movePin && point ? point.lng : undefined,
      note: v.note,
    };
    const parsed = suggestedEditSchema.safeParse(payload);
    if (!parsed.success) { setErrors(zodFieldErrors(parsed.error.issues)); setFormError('Please check the highlighted fields.'); return; }
    setErrors({}); setFormError(null);
    start(async () => {
      const res = await suggestEditAction(payload);
      if (!res.ok) { setErrors(res.fieldErrors ?? {}); setFormError(res.error); return; }
      setDone(true);
    });
  };

  if (done) {
    return (
      <div className="max-w-xl space-y-4">
        <Notice tone="success">Thanks — a moderator will check your suggestion. Changes appear once they’re approved.</Notice>
        <Link className="link" href={`/places/${current.slug}`}>Back to {current.name}</Link>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="max-w-2xl space-y-6">
      <Field label="Name" htmlFor="name" error={errors.name}><Input id="name" value={v.name} onChange={set('name')} /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category" htmlFor="categorySlug" error={errors.categorySlug}>
          <Select id="categorySlug" value={v.categorySlug} onChange={set('categorySlug')}>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select>
        </Field>
        <Field label="Neighbourhood or area" htmlFor="area" error={errors.area}><Input id="area" value={v.area} onChange={set('area')} /></Field>
      </div>
      <Field label="Street or landmark" htmlFor="address" error={errors.address}><Input id="address" value={v.address} onChange={set('address')} /></Field>
      <Field label="Description" htmlFor="description" error={errors.description}><Textarea id="description" value={v.description} onChange={set('description')} maxLength={1000} /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Website" htmlFor="website" error={errors.website}><Input id="website" value={v.website} onChange={set('website')} /></Field>
        <Field label="Phone" htmlFor="phone" error={errors.phone}><Input id="phone" type="tel" value={v.phone} onChange={set('phone')} /></Field>
      </div>
      <Field label="Public contact email" htmlFor="contactEmail" error={errors.contactEmail}><Input id="contactEmail" type="email" value={v.contactEmail} onChange={set('contactEmail')} /></Field>
      <Field label="Price range" htmlFor="priceLevel" error={errors.priceLevel}>
        <Select id="priceLevel" value={v.priceLevel} onChange={set('priceLevel')} className="max-w-56">
          <option value="">Not sure</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{PRICE[n]}</option>)}
        </Select>
      </Field>
      <HoursEditor value={hours} onChange={setHours} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Facilities</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {facilities.map((f) => <Checkbox key={f.slug} label={f.name} checked={fac.has(f.slug)} onChange={(e) => setFac((s) => { const n = new Set(s); if (e.target.checked) n.add(f.slug); else n.delete(f.slug); return n; })} />)}
        </div>
      </fieldset>
      <div className="border-t border-line pt-6">
        <Checkbox label="The pin is in the wrong spot" checked={movePin} onChange={(e) => setMovePin(e.target.checked)} />
        {movePin ? <div className="mt-4"><LocationPicker center={{ lat: current.lat, lng: current.lng, zoom: 17 }} value={point ?? { lat: current.lat, lng: current.lng }} onChange={setPoint} error={errors.lat} /></div> : null}
      </div>
      <Field label="Anything a moderator should know?" htmlFor="note" optional error={errors.note} hint="e.g. “Moved across the road in March”">
        <Textarea id="note" value={v.note} onChange={set('note')} maxLength={1000} />
      </Field>
      <FormError message={formError ?? errors.form} />
      <Button type="submit" size="lg" pending={pending}>Send suggestion</Button>
    </form>
  );
}
