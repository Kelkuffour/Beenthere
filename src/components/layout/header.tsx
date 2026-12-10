import Link from 'next/link';
import type { Viewer } from '@/server/auth/viewer';
import { Avatar } from '../ui/misc';
import { buttonClass } from '../ui/button';
import { IconSearch } from '../icons';
import { HeaderNavLink } from './header-link';

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={className} aria-label="BeenThere home">
      <span className="font-display text-[1.6rem] leading-none font-medium tracking-[-0.02em]">
        Been<span className="italic text-laterite">There</span>
      </span>
    </Link>
  );
}

export function Header({ viewer }: { viewer: Viewer | null }) {
  return (
    <header className="border-b border-line">
      <div className="wrap flex h-14 items-center gap-6 lg:h-16">
        <Wordmark />
        <form action="/search" role="search" className="relative ml-2 hidden max-w-sm flex-1 lg:block">
          <label htmlFor="header-q" className="sr-only">Search places</label>
          <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
          <input id="header-q" name="q" type="search" placeholder="Search places, areas, food…"
            className="h-10 w-full rounded-full border border-line-strong bg-paper-raised pr-4 pl-9 text-sm placeholder:text-ink-muted focus:border-ink focus:outline-none" />
        </form>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 lg:flex">
          <HeaderNavLink href="/" exact>Discover</HeaderNavLink>
          <HeaderNavLink href="/feed">Feed</HeaderNavLink>
          <HeaderNavLink href="/map">Map</HeaderNavLink>
          <HeaderNavLink href="/budget">Budget</HeaderNavLink>
          <HeaderNavLink href="/saved">Saved</HeaderNavLink>
          {viewer?.isModerator ? <HeaderNavLink href="/moderation">Moderation</HeaderNavLink> : null}
          <Link href="/contribute" className={buttonClass('primary', 'sm', 'ml-3')}>Contribute</Link>
          {viewer ? (
            <Link href={`/u/${viewer.username}`} className="ml-3 rounded-full" aria-label="Your profile">
              <Avatar name={viewer.displayName ?? viewer.username} avatarKey={viewer.avatarKey} size={34} />
            </Link>
          ) : (
            <Link href="/login" className="link ml-3 text-sm">Sign in</Link>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3 lg:hidden">
          {viewer?.isModerator ? <Link href="/moderation" className="link text-xs text-ink-soft">Moderation</Link> : null}
          <Link href="/map" className="link text-xs text-ink-soft">Map</Link>
          {!viewer ? <Link href="/login" className="link text-xs">Sign in</Link> : null}
        </div>
      </div>
    </header>
  );
}
