import Link from 'next/link';
import { Wordmark } from './header';

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line pb-28 lg:pb-12">
      <div className="wrap grid gap-10 pt-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Wordmark />
          <p className="mt-4 max-w-xs text-sm text-ink-muted">Real places. Real people. Real experiences. Every place, photo and price here was shared by a visitor, never by the business.</p>
        </div>
        <FooterList title="Discover" links={[['/feed', 'Feed'], ['/map', 'Map'], ['/budget', 'By budget'], ['/search', 'Search']]} />
        <FooterList title="Community" links={[['/contribute', 'Contribute'], ['/guidelines', 'Guidelines'], ['/report', 'Report a problem'], ['/settings/notices', 'Notices and appeals']]} />
        <FooterList title="About" links={[['/privacy', 'Privacy'], ['/terms', 'Terms']]} note="Accra · Kumasi" />
      </div>
    </footer>
  );
}

function FooterList({ title, links, note }: { title: string; links: [string, string][]; note?: string }) {
  return (
    <div>
      <h2 className="text-sm font-medium">{title}</h2>
      <ul className="mt-3 space-y-1 text-sm text-ink-muted">
        {links.map(([href, label]) => <li key={href}><Link className="inline-flex min-h-8 items-center hover:text-ink" href={href}>{label}</Link></li>)}
        {note ? <li className="pt-2">{note}</li> : null}
      </ul>
    </div>
  );
}
