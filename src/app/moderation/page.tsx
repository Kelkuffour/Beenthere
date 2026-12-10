import Link from 'next/link';
import { requireViewerPage } from '@/server/auth/viewer';
import { listOpenReports } from '@/server/services/governance';
import { REPORT_REASONS } from '@/lib/validation/social';
import { moderateContentAction, resolveReportAction } from '@/app/actions/moderation';
import { mediaUrl } from '@/lib/media';
import { EmptyState } from '@/components/ui/misc';
import { Flash } from '@/components/moderation/flash';
import { Hidden, ModButton, ModForm, ModNote, when } from '@/components/moderation/mod-ui';

export default async function ReportsQueue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewerPage('/moderation');
  const reports = await listOpenReports(viewer.id);
  return (
    <>
      <Flash msg={sp.msg} />
      <h2 className="display-sm mb-4">Open reports <span className="text-ink-muted">· oldest first</span></h2>
      {reports.length === 0 ? <EmptyState title="Queue is clear" /> : (
        <ul className="divide-y divide-line border-y border-line">
          {reports.map((r) => (
            <li key={r.id} className="grid gap-4 py-5 md:grid-cols-[1fr_24rem]">
              <div className="min-w-0 space-y-1.5">
                <p className="text-sm"><strong>{REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason}</strong> · {r.target_type} · {when(r.created_at)}</p>
                <p className="text-sm">{r.target_link ? <Link className="link" href={r.target_link} target="_blank">{r.target_label ?? 'View'}</Link> : <span className="text-ink-muted">Target no longer available</span>}</p>
                {r.photo_key ? <img src={mediaUrl(r.photo_key, 480)} alt="Reported photo" className="mt-2 max-h-48 w-auto" /> : null}
                {r.body ? <blockquote className="rounded-control bg-sunken px-3 py-2 text-sm text-ink-soft">{r.body.slice(0, 600)}</blockquote> : null}
                {r.details ? <p className="text-sm"><span className="meta">Reporter says:</span> {r.details}</p> : null}
                {r.duplicate_of_slug ? <p className="text-sm">Claimed duplicate of <Link className="link" href={`/places/${r.duplicate_of_slug}`}>{r.duplicate_of_slug}</Link> — merge from the Duplicates tab.</p> : null}
                <p className="meta">From {r.reporter ? `@${r.reporter}` : r.contact_email ? `anonymous (${r.contact_email})` : 'anonymous'}</p>
              </div>
              <div className="space-y-3">
                {r.target_type !== 'profile' ? (
                  <ModForm action={moderateContentAction}>
                    <Hidden name="targetType" value={r.target_type} /><Hidden name="targetId" value={r.target_id} /><Hidden name="reportId" value={r.id} />
                    <ModNote name="reason" placeholder="Reason (shown to the author)" required />
                    <ModButton name="action" value="hide">Hide</ModButton>
                    <ModButton name="action" value="remove" tone="danger">Remove</ModButton>
                  </ModForm>
                ) : <p className="meta">For profiles, use the Users tab to suspend.</p>}
                <ModForm action={resolveReportAction}>
                  <Hidden name="reportId" value={r.id} />
                  <ModNote />
                  <ModButton name="status" value="dismissed">Dismiss</ModButton>
                  <ModButton name="status" value="actioned">Mark handled</ModButton>
                </ModForm>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
