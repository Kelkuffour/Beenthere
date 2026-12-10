import Link from 'next/link';
import { buttonClass } from './button';

/** Cursor pagination as plain links: works without JavaScript and is crawlable. */
export function Pager({ basePath, params, nextCursor, isFirst, label = 'More' }: {
  basePath: string; params: Record<string, string | undefined>; nextCursor: string | null; isFirst: boolean; label?: string;
}) {
  if (!nextCursor && isFirst) return null;
  const qs = (cursor?: string) => {
    const s = new URLSearchParams(Object.entries({ ...params, cursor }).filter(([, v]) => v) as [string, string][]).toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  return (
    <nav aria-label="Pagination" className="mt-12 flex flex-col items-center gap-3 text-sm">
      {nextCursor ? <Link href={qs(nextCursor)} rel="next" className={buttonClass('secondary', 'md', 'min-w-40')}>{label}</Link> : <p className="meta">That’s everything.</p>}
      {!isFirst ? <Link href={qs()} className="link text-ink-muted">Back to the start</Link> : null}
    </nav>
  );
}
