import type { Metadata } from 'next';
import { getReference } from '@/server/services/reference';
import { firstParam } from '@/lib/validation/discovery';
import { MapExplorer } from '@/components/map/map-explorer';

export const metadata: Metadata = { title: 'Map', description: 'Explore places shared by the community on the map.', alternates: { canonical: '/map' } };

export default async function MapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ref = await getReference();
  const city = ref.cities.find((c) => c.slug === firstParam(sp.city)) ?? ref.cities[0];
  const category = ref.categories.find((c) => c.slug === firstParam(sp.category))?.slug;
  if (!city) return null;
  return (
    <>
      <h1 className="sr-only">Map of places in {city.name}</h1>
      <MapExplorer center={{ lat: city.lat, lng: city.lng, zoom: city.zoom }} citySlug={city.slug} category={category}
        cities={ref.cities.map((c) => ({ slug: c.slug, name: c.name, lat: c.lat, lng: c.lng, zoom: c.zoom }))}
        categories={ref.categories.map((c) => ({ slug: c.slug, name: c.name }))} />
    </>
  );
}
