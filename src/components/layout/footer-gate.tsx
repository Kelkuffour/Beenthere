'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Full-height tools (the map) have no footer below them. */
export function FooterGate({ children }: { children: ReactNode }) {
  return usePathname().startsWith('/map') ? null : <>{children}</>;
}
