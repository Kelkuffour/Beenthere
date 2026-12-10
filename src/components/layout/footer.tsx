import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line pb-28 lg:pb-12">
      <div className="wrap grid gap-8 pt-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-2xl">Real places. Real people. Real experiences.</p>
          <p className="meta mt-3 max-w-sm">
            BeenThere is built by the people who go out. Every place, photo and price here was added by a visitor — not by the business.
          </p>
        </div>
        <ul className="space-y-2 text-sm">
          <li><Link className="link" href="/guidelines">Community guidelines</Link></li>
          <li><Link className="link" href="/report">Report a problem</Link></li>
          <li><Link className="link" href="/settings/notices">Appeals</Link></li>
        </ul>
        <ul className="space-y-2 text-sm">
          <li><Link className="link" href="/privacy">Privacy policy</Link></li>
          <li><Link className="link" href="/terms">Terms of use</Link></li>
          <li className="meta">Accra · Kumasi</li>
        </ul>
      </div>
    </footer>
  );
}
