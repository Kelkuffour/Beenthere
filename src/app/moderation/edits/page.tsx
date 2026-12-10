import Link from 'next/link';
import { requireViewerPage } from '@/server/auth/viewer';
import { listPendingEdits } from '@/server/services/governance';
import { reviewEditAction } from '@/app/actions/moderation';
import { EmptyState } from '@/components/ui/misc';
import { Flash } from '@/components/moderation/flash';
import { Hidden, ModButton, ModForm, ModNote, when } from '@/components/moderation/mod-ui';

function show(v: unknown) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export default async function EditsQueue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewerPage('/moderation/edits');
  const edits = await listPendingEdits(viewer.id);
  return (
    <>
      <Flash msg={sp.msg} />
      <h2 className="display-sm mb-4">Suggested edits</h2>
      {edits.length === 0 ? <EmptyState title="No pending suggestions" /> : (
        <ul className="divide-y divide-line border-y border-line">
          {edits.map((e) => (
            <li key={e.id} className="space-y-3 py-5">
              <p className="text-sm"><Link className="link font-medium" href={`/places/${e.slug}`} target="_blank">{e.name}</Link> · by {e.username ? `@${e.username}` : 'deleted account'} · {when(e.created_at)}</p>
              <table className="w-full max-w-3xl text-sm">
                <thead><tr className="text-left text-ink-muted"><th className="w-40 py-1 font-normal">Field</th><th className="py-1 font-normal">Proposed</th></tr></thead>
                <tbody>
                  {Object.entries(e.changes).map(([k, v]) => (
                    <tr key={k} className="border-t border-line align-top"><td className="py-1.5 pr-3 font-medium">{k}</td><td className="py-1.5 break-words">{show(v)}</td></tr>
                  ))}
                </tbody>
              </table>
              {e.note ? <p className="text-sm"><span className="meta">Note:</span> {e.note}</p> : null}
              <ModForm action={reviewEditAction}>
                <Hidden name="editId" value={e.id} />
                <ModNote />
                <ModButton name="decision" value="reject">Reject</ModButton>
                <ModButton name="decision" value="approve" tone="primary">Approve &amp; apply</ModButton>
              </ModForm>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
