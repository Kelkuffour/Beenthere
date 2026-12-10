import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getViewer } from '@/server/auth/viewer';
import { moderationOverview } from '@/server/services/governance';
import { PathTabs } from '@/components/layout/header-link';

export const metadata: Metadata = { title: 'Moderation', robots: { index: false, follow: false } };

export default async function ModerationLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  // Non-moderators get a plain 404: the dashboard's existence isn't advertised.
  if (!viewer?.isModerator) notFound();
  const c = await moderationOverview(viewer.id);
  return (
    <div className="wrap py-6 md:py-10">
      <h1 className="display-lg">Moderation</h1>
      <div className="mt-4"><PathTabs label="Moderation sections" items={[
        { href: '/moderation', label: 'Reports', exact: true, count: c.reports },
        { href: '/moderation/edits', label: 'Edits', count: c.edits },
        { href: '/moderation/duplicates', label: 'Duplicates', count: c.submissions },
        { href: '/moderation/appeals', label: 'Appeals', count: c.appeals },
        { href: '/moderation/users', label: 'Users' },
        { href: '/moderation/log', label: 'Audit log' },
      ]} /></div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
