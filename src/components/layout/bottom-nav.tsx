'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { IconBookmark, IconCompass, IconPlus, IconSearch, IconUser } from '../icons';
import { sectionOf } from './header-link';

export function BottomNav({ profileHref }: { profileHref: string }) {
  const section = sectionOf(usePathname());
  const items = [
    { href: '/', label: 'Discover', icon: IconCompass, key: 'discover' },
    { href: '/search', label: 'Search', icon: IconSearch, key: 'search' },
    { href: '/contribute', label: 'Contribute', icon: IconPlus, key: 'contribute' },
    { href: '/saved', label: 'Saved', icon: IconBookmark, key: 'saved' },
    { href: profileHref, label: 'Profile', icon: IconUser, key: 'profile' },
  ] as const;
  return (
    <nav aria-label="Primary" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon, key }) => {
          const active = section === key;
          return (
            <li key={key}>
              <Link href={href} aria-current={active ? 'page' : undefined}
                className={cn('press flex h-[58px] flex-col items-center justify-center gap-0.5 text-[11px] transition-colors',
                  active ? 'font-semibold text-ink' : 'text-ink-muted hover:text-ink')}>
                {key === 'contribute' ? (
                  <span className={cn('flex h-8 w-11 items-center justify-center rounded-[10px] text-white transition-colors', active ? 'bg-accent-deep' : 'bg-accent')}>
                    <Icon size={20} strokeWidth={2} />
                  </span>
                ) : (
                  <span className="flex h-8 items-center"><Icon size={22} strokeWidth={active ? 2 : 1.6} /></span>
                )}
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
