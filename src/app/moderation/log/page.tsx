import { requireViewerPage } from '@/server/auth/viewer';
import { auditLog } from '@/server/services/governance';
import { when } from '@/components/moderation/mod-ui';

export default async function AuditLogPage() {
  const viewer = await requireViewerPage('/moderation/log');
  const rows = await auditLog(viewer.id);
  return (
    <>
      <h2 className="display-sm mb-1">Audit log</h2>
      <p className="meta mb-4">Every moderator action, newest first. Entries can’t be edited or deleted.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <thead><tr className="text-left text-ink-muted"><th className="py-1 font-normal">When</th><th className="py-1 font-normal">Moderator</th><th className="py-1 font-normal">Action</th><th className="py-1 font-normal">Target</th><th className="py-1 font-normal">Reason</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line align-top">
                <td className="py-2 pr-3 whitespace-nowrap">{when(r.created_at)}</td>
                <td className="py-2 pr-3">{r.moderator ? `@${r.moderator}` : 'system'}</td>
                <td className="py-2 pr-3 font-medium">{r.action}</td>
                <td className="py-2 pr-3"><span className="text-ink-soft">{r.target_type}</span> <code className="text-xs">{r.target_id.slice(0, 8)}</code></td>
                <td className="py-2">{r.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
