import type { Metadata } from 'next';
import Link from 'next/link';
import { getViewer } from '@/server/auth/viewer';
import { PlaceFinder } from '@/components/contribute/place-finder';

export const metadata: Metadata = { title: 'Contribute', robots: { index: false } };

const STEPS = ['Find the place', 'Add photos', 'Share your experience'];

export default async function ContributePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const q = typeof sp.q === 'string' ? sp.q.slice(0, 80) : '';
  return (
    <div className="wrap-narrow py-8 md:py-14">
      <h1 className="display-lg">Found a place worth sharing?</h1>
      <p className="mt-2 text-ink-muted">Add your photos and what it was like. Everything is credited to you; nobody owns a place.</p>
      <ol className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i === 0 ? 'flex items-center gap-2 font-medium text-ink' : 'flex items-center gap-2 text-ink-muted'} aria-current={i === 0 ? 'step' : undefined}>
            <span className={i === 0 ? 'grid size-6 place-items-center rounded-full bg-ink text-xs text-canvas' : 'grid size-6 place-items-center rounded-full border border-line-strong text-xs'}>{i + 1}</span>{s}
          </li>
        ))}
      </ol>
      <div className="mt-10"><PlaceFinder signedIn={Boolean(viewer)} initial={q} /></div>
      <p className="mt-10 text-sm text-ink-muted">Original photos and real visits only. Have a look at the <Link className="link" href="/guidelines">community guidelines</Link>.</p>
    </div>
  );
}
