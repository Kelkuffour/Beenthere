'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';
import { mediaSrcSet, mediaUrl } from '@/lib/media';

/**
 * Responsive community photograph: our own WebP renditions in srcset, lazy
 * loading, and the photo's dominant colour as the placeholder.
 */
export function Photo({
  storageKey, alt, color, sizes = '(min-width: 1024px) 33vw, 100vw', className, imgClassName, priority, maxWidth = 1600, aspect,
}: {
  storageKey: string; alt: string; color?: string | null; sizes?: string; className?: string; imgClassName?: string;
  priority?: boolean; maxWidth?: number; aspect?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className={cn('relative block overflow-hidden', className)} style={{ backgroundColor: color ?? 'var(--color-paper-sunk)', aspectRatio: aspect }}>
      <img
        src={mediaUrl(storageKey, maxWidth >= 960 ? 960 : 480)}
        srcSet={mediaSrcSet(storageKey, maxWidth)}
        sizes={sizes}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        data-loaded={loaded}
        ref={(el) => { if (el?.complete && el.naturalWidth > 0 && !loaded) setLoaded(true); }}
        onLoad={() => setLoaded(true)}
        className={cn('fade-in-img h-full w-full object-cover', imgClassName)}
      />
    </span>
  );
}

/** Shown where a place has no photographs left (e.g. after moderation). */
export function NoPhoto({ label, className }: { label: string; className?: string }) {
  return (
    <span className={cn('flex items-end bg-paper-sunk p-3', className)}>
      <span className="font-display text-lg italic leading-tight text-ink-muted">{label}</span>
    </span>
  );
}
