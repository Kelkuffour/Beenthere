import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './globals.css';
import { publicEnv } from '@/lib/public-env';
import { getViewer } from '@/server/auth/viewer';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { BottomNav } from '@/components/layout/bottom-nav';

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: 'BeenThere — real places, real people, real experiences', template: '%s · BeenThere' },
  description: 'Discover places in Accra and Kumasi through photos, honest reviews and real spending shared by people who have been there.',
  applicationName: 'BeenThere',
  openGraph: { siteName: 'BeenThere', type: 'website', locale: 'en_GH' },
  twitter: { card: 'summary_large_image' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#f6f2eb',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer().catch(() => null);
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only z-50 bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
        <Header viewer={viewer} />
        <main id="main" className="min-h-[60vh]">{children}</main>
        <Footer />
        <BottomNav profileHref={viewer ? `/u/${viewer.username}` : '/login'} />
      </body>
    </html>
  );
}
