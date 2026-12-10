import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'inverse';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-laterite text-white hover:bg-laterite-deep disabled:bg-laterite/50',
  secondary: 'border border-ink/80 text-ink hover:bg-ink hover:text-paper disabled:opacity-50',
  quiet: 'text-ink hover:bg-paper-sunk disabled:opacity-50',
  danger: 'bg-danger text-white hover:brightness-90 disabled:opacity-50',
  inverse: 'bg-paper-raised text-ink hover:bg-white disabled:opacity-60',
};
const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-xs gap-1.5',
  md: 'h-11 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra?: string) {
  return cn(
    'press inline-flex select-none items-center justify-center rounded-xs font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed',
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
