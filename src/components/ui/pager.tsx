import Link from 'next/link';
import { IconArrowRight } from '../icons';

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
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-between border-t border-line pt-5 text-sm">
      {!isFirst ? <Link href={qs()} className="link">Back to the start</Link> : <span />}
      {nextCursor ? <Link href={qs(nextCursor)} rel="next" className="inline-flex items-center gap-1.5 font-medium hover:text-laterite">{label} <IconArrowRight size={16} /></Link> : <span className="meta">That’s everything.</span>}
    </nav>
  );
}
