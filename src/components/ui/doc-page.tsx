import type { ReactNode } from 'react';

export function DocPage({ title, updated, intro, children }: { title: string; updated: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <article className="wrap py-10 md:py-14">
      <header className="max-w-2xl">
        <h1 className="display-lg">{title}</h1>
        <p className="meta mt-2">Last updated {updated}</p>
        {intro ? <div className="prose-bt mt-5 text-lg">{intro}</div> : null}
      </header>
      <div className="prose-bt mt-10 max-w-2xl space-y-5 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">{children}</div>
    </article>
  );
}
