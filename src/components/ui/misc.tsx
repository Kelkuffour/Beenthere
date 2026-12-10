import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatRating } from '@/lib/domain/ratings';
import { mediaUrl } from '@/lib/media';

export function Chip({ href, active, children, className }: { href: string; active?: boolean; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'press inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-xs font-medium transition-colors',
        active ? 'border-ink bg-ink text-paper' : 'border-line-strong text-ink-soft hover:border-ink hover:text-ink',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Numeric-first rating: "4.6" followed by five small marks. */
export function Rating({ value, count, size = 'md', showCount = true }: { value: number | string | null; count?: number; size?: 'sm' | 'md'; showCount?: boolean }) {
  if (value === null || value === undefined) {
    return <span className="meta">Not rated yet</span>;
  }
  const v = Number(value);
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`Rated ${formatRating(v)} out of 5${count !== undefined ? ` by ${count} ${count === 1 ? 'person' : 'people'}` : ''}`}>
      <span className={cn('font-display font-semibold tabular-nums text-ink', size === 'sm' ? 'text-sm' : 'text-base')}>{formatRating(v)}</span>
      <Marks value={v} size={size} />
      {showCount && count !== undefined ? <span className="meta">({count})</span> : null}
    </span>
  );
}

export function Marks({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' }) {
  const s = size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5';
  return (
    <span aria-hidden className="inline-flex gap-[3px]">
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className={cn('relative inline-block rotate-45 overflow-hidden bg-line', s)}>
            <span className="absolute inset-y-0 left-0 bg-laterite" style={{ width: `${fill * 100}%` }} />
          </span>
        );
      })}
    </span>
  );
}

export function Avatar({ name, avatarKey, size = 36 }: { name: string; avatarKey?: string | null; size?: number }) {
  const initials = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+|_/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·';
  if (avatarKey) {
    return <img src={mediaUrl(avatarKey, 480)} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-full bg-paper-sunk object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-ink font-display text-paper" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials}
    </span>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-t border-line py-12 md:py-16">
      <p className="display-sm max-w-xl">{title}</p>
      {children ? <div className="prose-bt mt-3 text-sm">{children}</div> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning'; children: ReactNode }) {
  const tones = { info: 'border-ink/40', success: 'border-moss text-moss', warning: 'border-laterite' };
  return <div role="status" className={cn('border-l-2 bg-paper-raised px-4 py-3 text-sm', tones[tone])}>{children}</div>;
}

export function SectionHeading({ title, kicker, href, linkLabel = 'See all' }: { title: string; kicker?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 border-t border-line pt-5">
      <div>
        <h2 className="display-md">{title}</h2>
        {kicker ? <p className="meta mt-1 max-w-xl">{kicker}</p> : null}
      </div>
      {href ? <Link href={href} className="link shrink-0 text-sm text-ink-soft">{linkLabel}</Link> : null}
    </div>
  );
}

export function CommunityLabel({ children = 'Community-reported' }: { children?: ReactNode }) {
  return <span className="meta italic">{children}</span>;
}
