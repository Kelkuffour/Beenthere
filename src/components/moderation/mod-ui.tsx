import type { ReactNode } from 'react';

export function ModForm({ action, children, className }: { action: (f: FormData) => Promise<void>; children: ReactNode; className?: string }) {
  return <form action={action} className={className ?? 'flex flex-wrap items-end gap-2'}>{children}</form>;
}

export function ModNote({ name = 'note', placeholder = 'Note for the audit log', required }: { name?: string; placeholder?: string; required?: boolean }) {
  return (
    <label className="flex-1 basis-56">
      <span className="sr-only">{placeholder}</span>
      <input name={name} placeholder={placeholder} required={required} maxLength={500} className="h-10 w-full rounded-control border border-line-strong bg-surface px-2 text-sm" />
    </label>
  );
}

export function ModButton({ children, tone = 'default', name, value }: { children: ReactNode; tone?: 'default' | 'danger' | 'primary'; name?: string; value?: string }) {
  const t = tone === 'danger' ? 'bg-danger text-white' : tone === 'primary' ? 'bg-ink text-canvas' : 'border border-line-strong hover:border-ink';
  return <button name={name} value={value} className={`press h-10 rounded-control px-3 text-sm font-medium ${t}`}>{children}</button>;
}

export function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

export function when(d: Date | string) {
  return new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
