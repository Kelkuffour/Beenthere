import type { Metadata } from 'next';
import Link from 'next/link';
import { getViewer } from '@/server/auth/viewer';
import { IconArrowRight, IconCamera, IconPen, IconPlus } from '@/components/icons';

export const metadata: Metadata = { title: 'Contribute', robots: { index: false } };

export default async function ContributePage() {
  const viewer = await getViewer();
  const items = [
    { href: '/places/new', icon: IconPlus, title: 'Add a place', body: 'Somewhere that isn’t on BeenThere yet. You’ll need one photo you took and a pin on the map.' },
    { href: '/search?intent=photos', icon: IconCamera, title: 'Add photos to a place', body: 'Find the place, then share recent photos from your visit.' },
    { href: '/search?intent=review', icon: IconPen, title: 'Review a place you visited', body: 'Rate it, say what it was like and — if you like — what you spent.' },
  ];
  return (
    <div className="wrap max-w-3xl py-8 md:py-14">
      <h1 className="display-lg">Share what you found</h1>
      <p className="mt-3 text-ink-soft">Everything here comes from people who went. Contributions are credited to you; nobody owns a place.</p>
      <ul className="mt-10 border-t border-line">
        {items.map(({ href, icon: Icon, title, body }) => (
          <li key={href} className="border-b border-line">
            <Link href={viewer || href.startsWith('/search') ? href : `/login?next=${encodeURIComponent(href)}`} className="group flex items-start gap-5 py-6">
              <Icon size={26} className="mt-1 shrink-0 text-laterite" />
              <span className="flex-1">
                <span className="font-display text-2xl group-hover:text-laterite-deep">{title}</span>
                <span className="mt-1 block text-ink-soft">{body}</span>
              </span>
              <IconArrowRight className="mt-2 shrink-0 text-ink-muted transition-transform group-hover:translate-x-1" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-ink-soft">Before you post, have a look at the <Link className="link" href="/guidelines">community guidelines</Link>. Original photos only, real visits only.</p>
    </div>
  );
}
