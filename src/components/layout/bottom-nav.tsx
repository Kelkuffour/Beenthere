'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { IconBookmark, IconCompass, IconPlus, IconSearch, IconUser } from '../icons';

export function BottomNav({ profileHref }: { profileHref: string }) {
  const path = usePathname();
  const items = [
    { href: '/', label: 'Discover', icon: IconCompass, active: path === '/' || path.startsWith('/feed') || path.startsWith('/map') },
    { href: '/search', label: 'Search', icon: IconSearch, active: path.startsWith('/search') || path.startsWith('/budget') },
    { href: '/contribute', label: 'Contribute', icon: IconPlus, active: path.startsWith('/contribute') || path === '/places/new' },
    { href: '/saved', label: 'Saved', icon: IconBookmark, active: path.startsWith('/saved') || path.startsWith('/collections') },
    { href: profileHref, label: 'Profile', icon: IconUser, active: path.startsWith('/u/') || path.startsWith('/settings') || path.startsWith('/login') },
  ];
  return (
    <nav aria-label="Primary" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur-sm lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon, active }) => (
          <li key={label}>
            <Link
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn('flex h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors', active ? 'text-ink' : 'text-ink-muted hover:text-ink')}
            >
              {label === 'Contribute' ? (
                <span className={cn('flex size-8 items-center justify-center rounded-full', active ? 'bg-laterite-deep text-white' : 'bg-laterite text-white')}>
                  <Icon size={20} />
                </span>
              ) : (
                <Icon size={22} className={active ? 'stroke-[2]' : undefined} />
              )}
              <span className={cn(label === 'Contribute' && 'sr-only')}>{label}</span>
              {active && label !== 'Contribute' ? <span aria-hidden className="absolute mt-[52px] h-0.5 w-5 bg-laterite" /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
