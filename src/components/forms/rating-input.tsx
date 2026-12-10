'use client';

import { cn } from '@/lib/cn';

const WORDS = ['', 'Poor', 'Below average', 'Good', 'Very good', 'Excellent'];

/** Five-point rating as a radio group (keyboard and screen-reader friendly). */
export function RatingInput({ name, value, onChange, label, size = 'lg', error }: {
  name: string; value: number | null; onChange: (v: number) => void; label: string; size?: 'lg' | 'sm'; error?: string;
}) {
  return (
    <fieldset>
      <legend className={cn('font-medium', size === 'lg' ? 'mb-2 text-sm' : 'mb-1 text-sm text-ink-soft')}>{label}</legend>
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" />
            <span aria-hidden className={cn(
              'grid place-items-center rounded-xs border font-display tabular-nums transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-laterite',
              size === 'lg' ? 'size-11 text-lg' : 'size-9 text-sm',
              value !== null && n <= value ? 'border-laterite bg-laterite text-white' : 'border-line-strong text-ink-soft hover:border-ink',
            )}>{n}</span>
            <span className="sr-only">{n} — {WORDS[n]}</span>
          </label>
        ))}
        {value ? <span className="ml-2 text-sm text-ink-soft">{WORDS[value]}</span> : null}
      </div>
      {error ? <p role="alert" className="mt-1 text-xs text-danger">{error}</p> : null}
    </fieldset>
  );
}

export function YesNo({ name, label, value, onChange }: { name: string; label: string; value: boolean | null; onChange: (v: boolean | null) => void }) {
  const opts: [string, boolean | null][] = [['Yes', true], ['No', false], ['Not sure', null]];
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="flex gap-2">
        {opts.map(([l, v]) => (
          <label key={l} className="cursor-pointer">
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} className="peer sr-only" />
            <span className="inline-flex h-9 items-center rounded-xs border border-line-strong px-3 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:outline-2 peer-focus-visible:outline-laterite">{l}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
