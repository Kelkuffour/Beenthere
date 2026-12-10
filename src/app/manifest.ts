import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BeenThere',
    short_name: 'BeenThere',
    description: 'See places before you go — photos, reviews and spending from people who have been there.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f6f2eb',
    theme_color: '#f6f2eb',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }, { src: '/apple-icon', sizes: '180x180', type: 'image/png' }],
  };
}
