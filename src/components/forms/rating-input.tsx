'use client';

import { cn } from '@/lib/cn';
import { IconStar } from '../icons';

const WORDS = ['', 'Poor', 'Below average', 'Good', 'Very good', 'Excellent'];

/** Five-point rating as a radio group (keyboard and screen-reader friendly). */
export function RatingInput({ name, value, onChange, label, size = 'lg', error }: {
  name: string; value: number | null; onChange: (v: number) => void; label: string; size?: 'lg' | 'sm'; error?: string;
}) {
  return (
    <fieldset>
      <legend className={cn('font-medium', size === 'lg' ? 'mb-2 text-sm' : 'mb-1 text-sm text-ink-soft')}>{label}</legend>
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" />
            <span aria-hidden className={cn(
              'grid place-items-center rounded-control transition-[color,transform] duration-150 hover:scale-110 peer-focus-visible:outline-2 peer-focus-visible:outline-accent',
              size === 'lg' ? 'size-11' : 'size-10',
              value !== null && n <= value ? 'text-ink' : 'text-line-strong/60 hover:text-ink-muted',
            )}><IconStar size={size === 'lg' ? 32 : 24} /></span>
            <span className="sr-only">{n} star{n === 1 ? '' : 's'}: {WORDS[n]}</span>
          </label>
        ))}
        {value ? <span className="reveal ml-3 text-sm font-medium">{WORDS[value]}</span> : null}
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
            <span className="inline-flex h-10 items-center rounded-control border border-line bg-surface px-3.5 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-canvas peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{l}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
