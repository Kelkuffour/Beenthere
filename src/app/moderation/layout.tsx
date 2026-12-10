import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getViewer } from '@/server/auth/viewer';
import { moderationOverview } from '@/server/services/governance';
import { HeaderNavLink } from '@/components/layout/header-link';

export const metadata: Metadata = { title: 'Moderation', robots: { index: false, follow: false } };

export default async function ModerationLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  // Non-moderators get a plain 404: the dashboard's existence isn't advertised.
  if (!viewer?.isModerator) notFound();
  const c = await moderationOverview(viewer.id);
  const n = (k: string) => (c[k] ? ` (${c[k]})` : '');
  return (
    <div className="wrap py-6 md:py-10">
      <h1 className="display-md">Moderation</h1>
      <nav aria-label="Moderation sections" className="scroll-row mt-4 flex gap-1 border-b border-line pb-2">
        <HeaderNavLink href="/moderation" exact>Reports{n('reports')}</HeaderNavLink>
        <HeaderNavLink href="/moderation/edits">Edits{n('edits')}</HeaderNavLink>
        <HeaderNavLink href="/moderation/duplicates">Duplicates{n('submissions')}</HeaderNavLink>
        <HeaderNavLink href="/moderation/appeals">Appeals{n('appeals')}</HeaderNavLink>
        <HeaderNavLink href="/moderation/users">Users</HeaderNavLink>
        <HeaderNavLink href="/moderation/log">Audit log</HeaderNavLink>
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
