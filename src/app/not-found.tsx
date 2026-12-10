import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap max-w-xl py-20">
      <p className="meta">404</p>
      <h1 className="display-lg mt-2">Nobody’s been here yet</h1>
      <p className="mt-4 text-ink-soft">This page doesn’t exist — or the place was merged or removed. Try searching for it.</p>
      <form action="/search" role="search" className="mt-6 flex gap-2">
        <label htmlFor="nf-q" className="sr-only">Search places</label>
        <input id="nf-q" name="q" type="search" placeholder="Search places" className="h-11 flex-1 rounded-xs border border-ink/70 bg-paper-raised px-3" />
        <button className="h-11 rounded-xs bg-ink px-5 text-sm text-paper">Search</button>
      </form>
      <p className="mt-6"><Link className="link" href="/">Back to discovering</Link></p>
    </div>
  );
}
