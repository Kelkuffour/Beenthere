'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

export function HeaderNavLink({ href, exact, children }: { href: string; exact?: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const active = exact ? path === href : path.startsWith(href);
  return (
    <Link href={href} aria-current={active ? 'page' : undefined}
      className={cn('relative rounded-xs px-3 py-2 text-sm transition-colors', active ? 'text-ink' : 'text-ink-soft hover:text-ink')}>
      {children}
      {active ? <span aria-hidden className="absolute inset-x-3 -bottom-[13px] h-0.5 bg-laterite" /> : null}
    </Link>
  );
}
