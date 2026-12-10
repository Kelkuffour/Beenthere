import Link from 'next/link';
import { IconArrowLeft } from '../icons';

export function PlaceContext({ slug, name, area, city, title, intro }: { slug: string; name: string; area: string; city: string; title: string; intro?: string }) {
  return (
    <header className="mb-8 max-w-2xl">
      <Link href={`/places/${slug}`} className="meta inline-flex items-center gap-1 hover:text-ink"><IconArrowLeft size={14} /> {name} · {area}, {city}</Link>
      <h1 className="display-lg mt-3">{title}</h1>
      {intro ? <p className="mt-3 text-ink-soft">{intro}</p> : null}
    </header>
  );
}
