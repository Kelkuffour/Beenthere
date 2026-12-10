import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const inputClass =
  'w-full rounded-control border border-line-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-ink-muted transition-colors hover:border-ink/60 focus:border-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent aria-[invalid=true]:border-danger md:text-sm';

export function Field({ label, hint, error, htmlFor, children, optional, className }: {
  label: ReactNode; hint?: ReactNode; error?: string; htmlFor: string; children: ReactNode; optional?: boolean; className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
        {optional ? <span className="ml-1.5 font-normal text-ink-muted">Optional</span> : null}
      </label>
      {hint ? <p id={`${htmlFor}-hint`} className="meta -mt-0.5">{hint}</p> : null}
      {children}
      {error ? <p id={`${htmlFor}-error`} role="alert" className="reveal text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}

export function describedBy(id: string, opts: { hint?: unknown; error?: unknown }) {
  return [opts.hint ? `${id}-hint` : null, opts.error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
}

export function Input(props: ComponentProps<'input'>) {
  return <input {...props} className={cn(inputClass, 'h-11 py-0', props.className)} />;
}

export function Textarea(props: ComponentProps<'textarea'>) {
  return <textarea {...props} className={cn(inputClass, 'min-h-28 leading-relaxed', props.className)} />;
}

export function Select(props: ComponentProps<'select'>) {
  return (
    <select
      {...props}
      className={cn(inputClass, 'h-11 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 fill=%27none%27 stroke=%27%23191919%27 stroke-width=%271.6%27%3E%3Cpath d=%27m2 4 4 4 4-4%27/%3E%3C/svg%3E")] bg-[position:right_0.75rem_center] bg-no-repeat py-0 pr-9', props.className)}
    />
  );
}

export function Checkbox({ label, hint, ...props }: ComponentProps<'input'> & { label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input type="checkbox" {...props} className="mt-0.5 size-[18px] shrink-0 accent-accent" />
      <span>
        <span className="text-ink">{label}</span>
        {hint ? <span className="meta mt-0.5 block">{hint}</span> : null}
      </span>
    </label>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p role="alert" className="reveal rounded-control border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">{message}</p>;
}
