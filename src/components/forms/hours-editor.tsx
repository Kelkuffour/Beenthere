'use client';

import { DAYS, type Day } from '@/lib/validation/location';

const LABEL: Record<Day, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

/** Opening hours as { mon: "08:00-22:00" | "closed" }. Days left "Not sure" are omitted. */
export function HoursEditor({ value, onChange }: { value: Partial<Record<Day, string>>; onChange: (v: Partial<Record<Day, string>>) => void }) {
  const set = (d: Day, v: string | undefined) => {
    const next = { ...value };
    if (v === undefined) delete next[d]; else next[d] = v;
    onChange(next);
  };
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Opening hours <span className="font-normal text-ink-muted">optional</span></legend>
      {DAYS.map((d) => {
        const v = value[d];
        const mode = v === undefined ? 'unknown' : v === 'closed' ? 'closed' : 'open';
        const [from, to] = mode === 'open' ? v!.split('-') : ['09:00', '21:00'];
        return (
          <div key={d} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-10 text-ink-soft">{LABEL[d]}</span>
            <label className="sr-only" htmlFor={`hours-${d}`}>{LABEL[d]} status</label>
            <select id={`hours-${d}`} value={mode} className="h-10 rounded-control border border-line-strong bg-surface px-2"
              onChange={(e) => set(d, e.target.value === 'unknown' ? undefined : e.target.value === 'closed' ? 'closed' : `${from}-${to}`)}>
              <option value="unknown">Not sure</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
            </select>
            {mode === 'open' ? (
              <>
                <label className="sr-only" htmlFor={`from-${d}`}>{LABEL[d]} opens</label>
                <input id={`from-${d}`} type="time" value={from} onChange={(e) => set(d, `${e.target.value}-${to}`)} className="h-10 rounded-control border border-line-strong bg-surface px-2" />
                <span aria-hidden>–</span>
                <label className="sr-only" htmlFor={`to-${d}`}>{LABEL[d]} closes</label>
                <input id={`to-${d}`} type="time" value={to} onChange={(e) => set(d, `${from}-${e.target.value}`)} className="h-10 rounded-control border border-line-strong bg-surface px-2" />
              </>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
