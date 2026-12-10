'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';
import { mediaSrcSet, mediaUrl } from '@/lib/media';
import { IconCamera } from '../icons';

/**
 * Responsive community photograph: our own WebP renditions in srcset, lazy
 * loading, reserved aspect ratio, and the photo's dominant colour as the
 * placeholder. No overlays, gradients or filters on photographs.
 */
export function Photo({
  storageKey, alt, color, sizes = '(min-width: 1024px) 33vw, 100vw', className, imgClassName, priority, maxWidth = 1600, aspect, zoom,
}: {
  storageKey: string; alt: string; color?: string | null; sizes?: string; className?: string; imgClassName?: string;
  priority?: boolean; maxWidth?: number; aspect?: string; zoom?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className={cn('relative block overflow-hidden', zoom && 'zoom-on-hover', className)} style={{ backgroundColor: color ?? 'var(--color-sunken)', aspectRatio: aspect }}>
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

/** Fallback for places whose photos were all removed (e.g. after moderation). */
export function NoPhoto({ label, className, aspect }: { label: string; className?: string; aspect?: string }) {
  return (
    <span className={cn('flex flex-col items-center justify-center gap-2 bg-sunken p-4 text-center text-ink-muted', className)} style={{ aspectRatio: aspect }}>
      <IconCamera size={22} />
      <span className="text-xs font-medium">{label}</span>
    </span>
  );
}
