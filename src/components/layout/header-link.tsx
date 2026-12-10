'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

/** Which top-level section a path belongs to. Shared by the header and the bottom bar. */
export function sectionOf(path: string): 'discover' | 'search' | 'contribute' | 'saved' | 'profile' | 'moderation' | null {
  if (path === '/' || /^\/(feed|map|budget)(\/|$)/.test(path)) return 'discover';
  if (path.startsWith('/search')) return 'search';
  if (path.startsWith('/contribute') || path === '/places/new') return 'contribute';
  if (path.startsWith('/saved') || path.startsWith('/collections')) return 'saved';
  if (path.startsWith('/u/') || path.startsWith('/settings') || path.startsWith('/login') || path.startsWith('/signup')) return 'profile';
  if (path.startsWith('/moderation')) return 'moderation';
  return null;
}

export function HeaderNavLink({ href, section, children }: { href: string; section: NonNullable<ReturnType<typeof sectionOf>>; children: React.ReactNode }) {
  const active = sectionOf(usePathname()) === section;
  return (
    <Link href={href} aria-current={active ? 'page' : undefined}
      className={cn('relative inline-flex h-10 items-center gap-1.5 rounded-control px-3 text-sm transition-colors',
        active ? 'font-medium text-ink' : 'text-ink-muted hover:bg-sunken hover:text-ink')}>
      {children}
      {active ? <span aria-hidden className="absolute inset-x-3 -bottom-[11px] h-0.5 rounded-full bg-ink" /> : null}
    </Link>
  );
}

/** Secondary navigation inside Discover: the ways to browse. */
export function DiscoverNav() {
  const path = usePathname();
  const items = [
    { href: '/', label: 'For you', active: path === '/' },
    { href: '/feed', label: 'Feed', active: path.startsWith('/feed') },
    { href: '/map', label: 'Map', active: path.startsWith('/map') },
    { href: '/budget', label: 'By budget', active: path.startsWith('/budget') },
  ];
  return (
    <nav aria-label="Ways to discover" className="scroll-row gap-1">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.active ? 'page' : undefined}
          className={cn('press inline-flex h-9 shrink-0 items-center rounded-control px-3 text-sm',
            i.active ? 'bg-ink font-medium text-canvas' : 'text-ink-muted hover:bg-sunken hover:text-ink')}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

/** Underlined tabs whose active state follows the current path (moderation, settings). */
export function PathTabs({ label, items }: { label: string; items: { href: string; label: string; exact?: boolean; count?: number }[] }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="scroll-row gap-6 border-b border-line">
      {items.map((t) => {
        const active = t.exact ? path === t.href : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined}
            className={cn('-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-sm transition-colors',
              active ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:text-ink')}>
            {t.label}
            {t.count ? <span className="rounded-[5px] bg-ink px-1.5 text-[11px] leading-[18px] font-semibold text-canvas tabular">{t.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
