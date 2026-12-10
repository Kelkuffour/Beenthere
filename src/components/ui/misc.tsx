import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatRating } from '@/lib/domain/ratings';
import { mediaUrl } from '@/lib/media';
import { IconArrowRight, IconStar } from '../icons';

/** Filter / segment chip. Squared (8px), not a pill: chips are controls. */
export function chipClass(active?: boolean, extra?: string) {
  return cn(
    'press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-sm whitespace-nowrap',
    active ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface text-ink-soft hover:border-ink/50 hover:text-ink',
    extra,
  );
}

export function Chip({ href, active, children, className, scroll }: { href: string; active?: boolean; children: ReactNode; className?: string; scroll?: boolean }) {
  return (
    <Link href={href} scroll={scroll} aria-current={active ? 'page' : undefined} className={chipClass(active, className)}>
      {children}
    </Link>
  );
}

/** Underlined text tabs (feed filters, profile sections, sort). */
export function Tabs({ label, items, className }: { label: string; items: { href: string; label: ReactNode; active: boolean; count?: number }[]; className?: string }) {
  return (
    <nav aria-label={label} className={cn('scroll-row gap-6 border-b border-line', className)}>
      {items.map((t) => (
        <Link key={t.href} href={t.href} scroll={t.href.startsWith('#') ? undefined : false} aria-current={t.active ? 'page' : undefined}
          className={cn('-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-sm transition-colors',
            t.active ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:text-ink')}>
          {t.label}
          {t.count !== undefined ? <span className="tabular text-ink-muted">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Rating: a single star glyph, the number, and the count. */
export function Rating({ value, count, size = 'md', showCount = true }: { value: number | string | null; count?: number; size?: 'sm' | 'md'; showCount?: boolean }) {
  if (value === null || value === undefined) {
    return <span className="meta">No ratings yet</span>;
  }
  const v = Number(value);
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Rated ${formatRating(v)} out of 5${count !== undefined ? ` by ${count} ${count === 1 ? 'person' : 'people'}` : ''}`}>
      <IconStar size={size === 'sm' ? 14 : 16} className="text-ink" />
      <span className={cn('tabular font-semibold text-ink', size === 'sm' ? 'text-xs' : 'text-sm')}>{formatRating(v)}</span>
      {showCount && count !== undefined ? <span className={cn('tabular text-ink-muted', size === 'sm' ? 'text-xs' : 'text-sm')}>({count})</span> : null}
    </span>
  );
}

/** Five quiet bars for a score out of 5 (review sub-ratings, breakdowns). */
export function Marks({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' }) {
  return (
    <span aria-hidden className={cn('inline-flex gap-0.5', size === 'sm' ? 'w-16' : 'w-20')}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className="relative h-1 flex-1 overflow-hidden rounded-full bg-line">
            <span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${fill * 100}%` }} />
          </span>
        );
      })}
    </span>
  );
}

export function Avatar({ name, avatarKey, size = 36 }: { name: string; avatarKey?: string | null; size?: number }) {
  const initials = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+|_/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·';
  if (avatarKey) {
    return <img src={mediaUrl(avatarKey, 480)} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-full bg-sunken object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-sunken font-semibold text-ink-soft" style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36) }}>
      {initials}
    </span>
  );
}

/** Empty states read as an invitation, not an error. */
export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-panel border border-dashed border-line-strong/60 px-6 py-12 text-center md:py-16', className)}>
      <p className="display-sm mx-auto max-w-md">{title}</p>
      {children ? <div className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{children}</div> : null}
      {action ? <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning'; children: ReactNode }) {
  const tones = { info: 'border-line bg-surface', success: 'border-accent/30 bg-accent-wash text-accent-deep', warning: 'border-warning/30 bg-[#f8f1e4] text-[#5e3d07]' };
  return <div role="status" className={cn('reveal rounded-control border px-4 py-3 text-sm', tones[tone])}>{children}</div>;
}

export function SectionHeading({ title, kicker, href, linkLabel = 'See all', id, as: As = 'h2' }: { title: string; kicker?: ReactNode; href?: string; linkLabel?: string; id?: string; as?: 'h2' | 'h3' }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 md:mb-6">
      <div className="min-w-0">
        <As id={id} className="display-md">{title}</As>
        {kicker ? <p className="meta mt-1 max-w-xl">{kicker}</p> : null}
      </div>
      {href ? (
        <Link href={href} className="group inline-flex h-9 shrink-0 items-center gap-1 text-sm font-medium text-ink hover:text-accent">
          {linkLabel}<IconArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      ) : null}
    </div>
  );
}

export function CommunityLabel({ children = 'Reported by visitors' }: { children?: ReactNode }) {
  return <span className="meta mt-2 block">{children}</span>;
}

/** Development-only marker for seeded content, so placeholders are never mistaken for real visits. */
export function DevSeedBadge() {
  return <span className="inline-flex h-5 items-center rounded-[4px] border border-warning/40 bg-[#f8f1e4] px-1.5 text-[11px] font-medium text-[#5e3d07]">Dev sample</span>;
}
