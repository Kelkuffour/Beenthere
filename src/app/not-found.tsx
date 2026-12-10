import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap-narrow py-20 md:py-28">
      <p className="meta">404</p>
      <h1 className="display-lg mt-2">Nobody’s been here yet</h1>
      <p className="mt-4 text-ink-muted">This page doesn’t exist, or the place was merged or removed. Try searching for it.</p>
      <form action="/search" role="search" className="mt-6 flex gap-2">
        <label htmlFor="nf-q" className="sr-only">Search places</label>
        <input id="nf-q" name="q" type="search" placeholder="Search places, neighbourhoods..." className="h-11 flex-1 rounded-control border border-line-strong bg-surface px-3 text-base md:text-sm" />
        <button className="h-11 rounded-control bg-ink px-5 text-sm font-medium text-canvas hover:bg-ink-soft">Search</button>
      </form>
      <p className="mt-6"><Link className="link" href="/">Back to discovering</Link></p>
    </div>
  );
}
