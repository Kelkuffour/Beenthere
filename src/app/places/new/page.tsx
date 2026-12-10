import type { Metadata } from 'next';
import { requireViewerPage } from '@/server/auth/viewer';
import { getAreas, getReference } from '@/server/services/reference';
import { firstParam } from '@/lib/validation/discovery';
import { Notice } from '@/components/ui/misc';
import { NewPlaceForm } from './new-place-form';

export const metadata: Metadata = { title: 'Add a place', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function NewPlacePage({ searchParams }: Props) {
  const sp = await searchParams;
  const viewer = await requireViewerPage('/places/new');
  const ref = await getReference();
  const cities = await Promise.all(ref.cities.map(async (c) => ({
    slug: c.slug, name: c.name, lat: c.lat, lng: c.lng, zoom: c.zoom, areas: (await getAreas(c.slug)).map((a) => a.name),
  })));
  const home = ref.cities.find((c) => c.id === viewer.homeCityId)?.slug;
  const name = firstParam(sp.name)?.slice(0, 120);

  return (
    <div className="wrap py-8 md:py-12">
      <header className="mb-8 max-w-2xl">
        <p className="meta mb-2">Contribute</p>
        <h1 className="display-lg">Add a place</h1>
        <p className="mt-3 text-ink-soft">Somewhere worth knowing that isn’t on BeenThere yet. We’ll check nearby places as you go so each place has one profile.</p>
      </header>
      {viewer.suspendedUntil ? (
        <Notice tone="warning">Your account can’t contribute right now. See Settings → Moderation notices.</Notice>
      ) : (
        <NewPlaceForm cities={cities} categories={ref.categories.map((c) => ({ slug: c.slug, name: c.name }))}
          facilities={ref.facilities} photoCategories={ref.photoCategories}
          initial={{ name, citySlug: firstParam(sp.city) ?? home, categorySlug: firstParam(sp.category) }} />
      )}
    </div>
  );
}
