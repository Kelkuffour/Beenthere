import Link from 'next/link';
import type { Viewer } from '@/server/auth/viewer';
import { Avatar } from '../ui/misc';
import { buttonClass } from '../ui/button';
import { IconPlus, IconSearch } from '../icons';
import { HeaderNavLink } from './header-link';

/** Brand mark: a "visited" ring with a centre point, set beside the wordmark. */
export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      <rect width="64" height="64" rx="16" fill="currentColor" />
      <circle cx="32" cy="32" r="14" fill="none" stroke="var(--color-canvas)" strokeWidth="5.5" />
      <circle cx="32" cy="32" r="4.5" fill="var(--color-canvas)" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={className} aria-label="BeenThere home">
      <span className="inline-flex items-center gap-2 text-[1.1875rem] leading-none font-semibold tracking-[-0.045em] text-ink">
        <BrandMark />BeenThere
      </span>
    </Link>
  );
}

export function Header({ viewer }: { viewer: Viewer | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas">
      <div className="wrap flex h-14 items-center gap-4 lg:h-16">
        <Wordmark className="press -ml-1 rounded-control px-1 py-1.5" />
        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 lg:flex">
          <HeaderNavLink href="/" section="discover">Discover</HeaderNavLink>
          <HeaderNavLink href="/search" section="search"><IconSearch size={17} />Search</HeaderNavLink>
          <HeaderNavLink href="/saved" section="saved">Saved</HeaderNavLink>
          {viewer?.isModerator ? <HeaderNavLink href="/moderation" section="moderation">Moderation</HeaderNavLink> : null}
        </nav>
        <div className="ml-auto hidden items-center gap-3 lg:flex">
          <Link href="/contribute" className={buttonClass('accent', 'sm', 'px-3.5')}><IconPlus size={17} />Contribute</Link>
          {viewer ? (
            <Link href={`/u/${viewer.username}`} className="press rounded-full" aria-label="Your profile">
              <Avatar name={viewer.displayName ?? viewer.username} avatarKey={viewer.avatarKey} size={36} />
            </Link>
          ) : (
            <Link href="/login" className={buttonClass('secondary', 'sm')}>Sign in</Link>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1 lg:hidden">
          {viewer?.isModerator ? <Link href="/moderation" className={buttonClass('quiet', 'sm', 'text-ink-muted')}>Moderation</Link> : null}
          {!viewer ? <Link href="/login" className={buttonClass('secondary', 'sm')}>Sign in</Link> : null}
        </div>
      </div>
    </header>
  );
}
