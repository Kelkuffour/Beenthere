'use client';

import { Field, Input } from '../ui/field';

export interface SpendingValue { amount: string; partySize: string }

/** "What did you spend?" — total for the group plus party size; per-person is derived. */
export function SpendingFields({ value, onChange, currencyLabel = 'GH₵', errors }: {
  value: SpendingValue; onChange: (v: SpendingValue) => void; currencyLabel?: string; errors?: { amount?: string; partySize?: string };
}) {
  const amount = Number(value.amount);
  const party = Number(value.partySize) || 1;
  const per = amount > 0 ? amount / party : null;
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">What did you spend? <span className="font-normal text-ink-muted">optional</span></legend>
      <p className="meta">Your total for the visit and how many people it covered. Helps others plan — shown as a community report, never as an official price.</p>
      <div className="grid grid-cols-2 gap-4">
        <Field label={`Total (${currencyLabel})`} htmlFor="spend-amount" error={errors?.amount}>
          <Input id="spend-amount" inputMode="decimal" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value.replace(/[^0-9.]/g, '') })} />
        </Field>
        <Field label="People" htmlFor="spend-party" error={errors?.partySize}>
          <Input id="spend-party" type="number" min={1} max={50} value={value.partySize} onChange={(e) => onChange({ ...value, partySize: e.target.value })} />
        </Field>
      </div>
      {per ? <p className="meta" aria-live="polite">≈ {currencyLabel}{per.toFixed(per < 100 ? 2 : 0)} per person</p> : null}
    </fieldset>
  );
}

export function spendingPayload(v: SpendingValue) {
  if (!v.amount.trim()) return undefined;
  return { amount: v.amount, partySize: v.partySize || '1' };
}
