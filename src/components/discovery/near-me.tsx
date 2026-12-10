'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { IconLocate } from '../icons';
import { chipClass } from '../ui/misc';

/** Asks for the device position only on click; otherwise search works by city/area. */
export function NearMeButton({ basePath = '/search' }: { basePath?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [state, setState] = useState<'idle' | 'locating' | 'denied'>('idle');
  const active = params.has('near');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={state === 'locating'}
        onClick={() => {
          const next = new URLSearchParams(params.toString());
          next.delete('cursor');
          if (active) { next.delete('near'); next.delete('radiusKm'); if (next.get('sort') === 'distance') next.delete('sort'); router.push(`${basePath}?${next}`); return; }
          if (!('geolocation' in navigator)) { setState('denied'); return; }
          setState('locating');
          navigator.geolocation.getCurrentPosition(
            (p) => {
              setState('idle');
              next.set('near', `${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`);
              if (!next.get('sort') || next.get('sort') === 'relevance') next.set('sort', 'distance');
              router.push(`${basePath}?${next}`);
            },
            () => setState('denied'),
            { timeout: 10000, maximumAge: 300000 },
          );
        }}
        className={chipClass(active)}>
        <IconLocate size={16} /> {state === 'locating' ? 'Locating…' : 'Near me'}{active ? <span className="sr-only"> (on, press to turn off)</span> : null}
      </button>
      {state === 'denied' ? <span role="alert" className="text-xs text-ink-soft">Location unavailable. Choose a city or area instead.</span> : null}
    </div>
  );
}
