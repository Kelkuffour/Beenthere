'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { IconLocate } from '../icons';

const LeafletMap = dynamic(() => import('../map/leaflet-map').then((m) => m.LeafletMap), {
  ssr: false,
  loading: () => <div className="skeleton aspect-[4/3] w-full rounded-photo md:aspect-[16/9]" />,
});

/**
 * Choose coordinates by tapping/dragging on the map. Device location is only
 * requested when the person presses "Use my location"; manual selection always works.
 */
export function LocationPicker({ center, value, onChange, error }: {
  center: { lat: number; lng: number; zoom: number };
  value: { lat: number; lng: number } | null;
  onChange: (p: { lat: number; lng: number }) => void;
  error?: string;
}) {
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium" id="map-label">Pin it on the map</p>
        <button type="button" disabled={locating}
          onClick={() => {
            if (!('geolocation' in navigator)) { setGeoError('Your browser can’t share its location. Tap the map instead.'); return; }
            setLocating(true);
            navigator.geolocation.getCurrentPosition(
              (pos) => { setLocating(false); setGeoError(null); onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
              () => { setLocating(false); setGeoError('Couldn’t get your location. Tap the map to place the pin instead.'); },
              { enableHighAccuracy: true, timeout: 10000 },
            );
          }}
          className="press inline-flex h-10 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 text-sm font-medium hover:border-ink">
          <IconLocate size={16} /> {locating ? 'Locating…' : 'Use my location'}
        </button>
      </div>
      <LeafletMap center={center} zoom={center.zoom} picker={value} onPick={onChange}
        label="Map: tap to place the pin at the entrance" className="aspect-[4/3] w-full rounded-photo border border-line md:aspect-[16/9]" />
      <p className="meta mt-2" aria-live="polite">
        {value ? `Pinned at ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}. Drag the pin to adjust.` : 'Tap the map at the entrance. Zoom in for accuracy.'}
      </p>
      {geoError ? <p role="alert" className="mt-1 text-xs text-danger">{geoError}</p> : null}
      {error ? <p role="alert" className="mt-1 text-xs text-danger">{error}</p> : null}
    </div>
  );
}
