import type { MetadataRoute } from 'next';
import { asAnon } from '@/server/db/client';
import { publicEnv } from '@/lib/public-env';

export const revalidate = 3600;

/** Places with at least one photo, active contributor profiles and public collections. Up to 45k URLs. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv.siteUrl;
  const statics: MetadataRoute.Sitemap = ['/', '/feed', '/map', '/budget', '/guidelines', '/privacy', '/terms'].map((p) => ({ url: `${base}${p}` }));
  try {
    const rows = await asAnon(async (tx) => {
      const places = await tx<{ slug: string; updated: Date }[]>`
        select slug, last_activity_at as updated from locations where status = 'active' and photo_count > 0 order by last_activity_at desc limit 40000`;
      const people = await tx<{ username: string }[]>`
        select pr.username::text from profiles pr where exists (select 1 from posts p where p.user_id = pr.id and p.status = 'active') limit 4000`;
      const cols = await tx<{ id: string; updated: Date }[]>`
        select co.id, co.updated_at as updated from collections co where co.is_public and co.status = 'active'
           and (select count(*) from collection_items ci where ci.collection_id = co.id) >= 3 limit 1000`;
      return { places, people, cols };
    });
    return [
      ...statics,
      ...rows.places.map((p) => ({ url: `${base}/places/${p.slug}`, lastModified: p.updated })),
      ...rows.people.map((p) => ({ url: `${base}/u/${p.username}` })),
      ...rows.cols.map((c) => ({ url: `${base}/collections/${c.id}`, lastModified: c.updated })),
    ];
  } catch {
    return statics;
  }
}
