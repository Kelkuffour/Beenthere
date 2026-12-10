'use client';

import { LeafletMap } from './leaflet-map';

export function PlaceMap({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  return (
    <LeafletMap center={{ lat, lng }} zoom={16} markers={[{ id: 'p', lat, lng, label: name }]}
      label={`Map showing ${name}`} className="aspect-[4/3] w-full rounded-photo" />
  );
}
