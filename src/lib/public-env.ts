/** Public (browser-safe) configuration. */
export const publicEnv = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  mediaBaseUrl: (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '/media').replace(/\/$/, ''),
  tileUrl: process.env.NEXT_PUBLIC_MAP_TILE_URL ?? 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
  tileAttribution:
    process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ?? '&copy; OpenStreetMap contributors &copy; CARTO',
};

export const authConfigured = Boolean(publicEnv.supabaseUrl && publicEnv.supabaseAnonKey);
