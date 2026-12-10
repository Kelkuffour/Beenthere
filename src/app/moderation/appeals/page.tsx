import { requireViewerPage } from '@/server/auth/viewer';
import { listAppeals } from '@/server/services/governance';
import { appealDecisionAction } from '@/app/actions/moderation';
import { EmptyState } from '@/components/ui/misc';
import { Flash } from '@/components/moderation/flash';
import { Hidden, ModButton, ModForm, ModNote, when } from '@/components/moderation/mod-ui';

export default async function AppealsQueue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewerPage('/moderation/appeals');
  const appeals = await listAppeals(viewer.id);
  return (
    <>
      <Flash msg={sp.msg} />
      <h2 className="display-sm mb-1">Appeals</h2>
      <p className="meta mb-4">Overturning restores the content or lifts the suspension. Ideally a different moderator reviews the appeal.</p>
      {appeals.length === 0 ? <EmptyState title="No open appeals" /> : (
        <ul className="divide-y divide-line border-y border-line">
          {appeals.map((a) => (
            <li key={a.id} className="space-y-2 py-5 text-sm">
              <p><strong>@{a.username}</strong> · {when(a.created_at)}{a.action ? ` · appealing “${a.action}” on ${a.target_type}` : ' · general appeal'}</p>
              {a.reason ? <p><span className="meta">Original reason:</span> {a.reason}</p> : null}
              <blockquote className="rounded-control bg-sunken px-3 py-2 text-ink-soft">{a.message}</blockquote>
              <ModForm action={appealDecisionAction}>
                <Hidden name="appealId" value={a.id} /><ModNote placeholder="Decision note (shown to the person)" required />
                <ModButton name="status" value="upheld">Uphold</ModButton>
                <ModButton name="status" value="overturned" tone="primary">Overturn</ModButton>
              </ModForm>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
