import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'inverse' | 'accent';
type Size = 'sm' | 'md' | 'lg';

/*
 * Buttons (DESIGN.md, "Buttons"): solid ink for the main action on a screen,
 * outlined for secondary, quiet for tertiary. Accent is reserved for
 * contributing. Hover changes the fill, press scales to 0.97.
 */
const variants: Record<Variant, string> = {
  primary: 'bg-ink text-canvas hover:bg-ink-soft disabled:bg-ink/40',
  accent: 'bg-accent text-white hover:bg-accent-deep disabled:bg-accent/50',
  secondary: 'border border-line-strong bg-surface text-ink hover:border-ink hover:bg-sunken disabled:opacity-50',
  quiet: 'text-ink hover:bg-sunken disabled:opacity-50',
  danger: 'bg-danger text-white hover:bg-[#8a2123] disabled:opacity-50',
  inverse: 'bg-surface text-ink hover:bg-sunken disabled:opacity-60',
};
const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5',
  md: 'h-11 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra?: string) {
  return cn(
    'press inline-flex select-none items-center justify-center rounded-control font-medium whitespace-nowrap disabled:cursor-not-allowed',
    variants[variant], sizes[size], extra,
  );
}

export function Button({ variant, size, className, pending, children, ...props }: ComponentProps<'button'> & { variant?: Variant; size?: Size; pending?: boolean }) {
  return (
    <button {...props} disabled={props.disabled || pending} aria-busy={pending || undefined} className={buttonClass(variant, size, className)}>
      {pending ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, children, ...props }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size; children: ReactNode }) {
  return (
    <Link {...props} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent', className)} />;
}
