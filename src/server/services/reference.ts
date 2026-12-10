import 'server-only';
import { asAnon, type Sql } from '../db/client';

export interface City { id: number; slug: string; name: string; countryCode: string; countryName: string; currency: string; lat: number; lng: number; zoom: number }
export interface Category { id: number; slug: string; name: string; pluralName: string; description: string | null; dimensions: { slug: string; name: string }[] }
export interface Option { slug: string; name: string }
export interface Reference { cities: City[]; categories: Category[]; photoCategories: Option[]; facilities: Option[] }

let cache: { at: number; value: Reference } | null = null;
const TTL = 5 * 60_000;

/** Taxonomy and launch geography. Changes rarely; cached in-process for 5 minutes. */
export async function getReference(): Promise<Reference> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  const value = await asAnon(async (tx) => {
    const cities = await tx<City[]>`
      select c.id, c.slug, c.name, c.country_code as "countryCode", co.name as "countryName", co.currency,
             st_y(c.center::geometry) as lat, st_x(c.center::geometry) as lng, c.default_zoom as zoom
        from cities c join countries co on co.code = c.country_code
       where c.is_active and co.is_active order by c.sort_order, c.name`;
    const categories = await tx<Category[]>`
      select c.id, c.slug, c.name, c.plural_name as "pluralName", c.description,
             coalesce((select json_agg(json_build_object('slug', d.slug, 'name', d.name) order by crd.sort_order)
                         from category_rating_dimensions crd join rating_dimensions d on d.slug = crd.dimension
                        where crd.category_id = c.id), '[]'::json) as dimensions
        from categories c where c.is_active order by c.sort_order, c.name`;
    const photoCategories = await tx<Option[]>`select slug, name from photo_categories order by sort_order`;
    const facilities = await tx<Option[]>`select slug, name from facilities order by sort_order`;
    return { cities: [...cities], categories: [...categories], photoCategories: [...photoCategories], facilities: [...facilities] };
  });
  cache = { at: Date.now(), value };
  return value;
}

export async function getAreas(citySlug: string): Promise<{ id: number; name: string; slug: string }[]> {
  return asAnon(async (tx) => [
    ...(await tx<{ id: number; name: string; slug: string }[]>`
      select a.id, a.name, a.slug from areas a join cities c on c.id = a.city_id
       where c.slug = ${citySlug} order by a.name`),
  ]);
}

export async function cityBySlug(slug: string | undefined | null): Promise<City | undefined> {
  if (!slug) return undefined;
  return (await getReference()).cities.find((c) => c.slug === slug);
}

export async function categoryBySlug(slug: string | undefined | null): Promise<Category | undefined> {
  if (!slug) return undefined;
  return (await getReference()).categories.find((c) => c.slug === slug);
}

/** Test hook. */
export function resetReferenceCache(_tx?: Sql) {
  cache = null;
}
