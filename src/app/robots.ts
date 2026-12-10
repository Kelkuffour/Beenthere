import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/public-env';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/moderation', '/settings', '/saved', '/login', '/signup', '/auth/', '/places/new', '/report', '/*/edit', '/*/review', '/*/photos/new'] }],
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
  };
}
