import type { Metadata } from 'next';
import Link from 'next/link';
import { requireViewerPage } from '@/server/auth/viewer';
import { myModerationNotices } from '@/server/services/governance';
import { REPORT_REASONS } from '@/lib/validation/social';
import { formatDate } from '@/lib/domain/dates';
import { AppealForm } from '@/components/settings/appeal-form';
import { IconArrowLeft } from '@/components/icons';

export const metadata: Metadata = { title: 'Moderation notices', robots: { index: false } };

const ACTION_TEXT: Record<string, string> = {
  'content.hide': 'Hidden', 'content.remove': 'Removed', 'content.restore': 'Restored',
  'account.suspend': 'Account suspended', 'account.unsuspend': 'Suspension lifted', 'account.role': 'Role changed',
  'edit.approve': 'Suggested edit approved', 'edit.reject': 'Suggested edit rejected',
  'appeal.upheld': 'Appeal upheld (decision stands)', 'appeal.overturned': 'Appeal accepted (decision reversed)',
  'submission.approved': 'Place approved', 'submission.rejected': 'Place not published',
};
const APPEALABLE = ['content.hide', 'content.remove', 'account.suspend'];

export default async function NoticesPage() {
  const viewer = await requireViewerPage('/settings/notices');
  const n = await myModerationNotices(viewer);
  const h = 'display-sm mb-3 mt-10';
  return (
    <div className="wrap max-w-3xl py-8 md:py-12">
      <Link href="/settings" className="meta inline-flex items-center gap-1 hover:text-ink"><IconArrowLeft size={14} /> Settings</Link>
      <h1 className="display-lg mt-3">Moderation notices</h1>
      <p className="mt-2 text-ink-soft">Decisions that affect you, and what happened to things you reported or suggested.</p>

      <h2 className={h}>Decisions about your account or content</h2>
      {n.actions.length === 0 ? <p className="text-sm text-ink-soft">Nothing here. All clear.</p> : (
        <ul className="divide-y divide-line border-y border-line">
          {n.actions.map((a) => (
            <li key={a.id} className="space-y-1 py-4 text-sm">
              <p><strong>{ACTION_TEXT[a.action] ?? a.action}</strong> · your {a.target_type === 'profile' ? 'account' : a.target_type} · {formatDate(a.created_at)}</p>
              {a.reason ? <p className="text-ink-soft">Reason: {a.reason}</p> : null}
              {a.appeal_status ? <p className="meta">Appeal: {a.appeal_status}</p> : APPEALABLE.includes(a.action) ? <AppealForm actionId={a.id} /> : null}
            </li>
          ))}
        </ul>
      )}

      <h2 className={h}>Places you sent for review</h2>
      {n.submissions.length === 0 ? <p className="text-sm text-ink-soft">None.</p> : (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {n.submissions.map((s) => <li key={s.id} className="py-3">{s.submitted_name} · {s.status.replace('_', ' ')} · {formatDate(s.created_at)}{s.review_note ? ` — ${s.review_note}` : ''}</li>)}
        </ul>
      )}

      <h2 className={h}>Your suggested edits</h2>
      {n.edits.length === 0 ? <p className="text-sm text-ink-soft">None.</p> : (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {n.edits.map((e) => <li key={e.id} className="py-3"><Link className="link" href={`/places/${e.slug}`}>{e.name}</Link> · {e.status} · {formatDate(e.created_at)}{e.review_note ? ` — ${e.review_note}` : ''}</li>)}
        </ul>
      )}

      <h2 className={h}>Your reports</h2>
      {n.reports.length === 0 ? <p className="text-sm text-ink-soft">None.</p> : (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {n.reports.map((r) => <li key={r.id} className="py-3">{REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason} ({r.target_type}) · {r.status} · {formatDate(r.created_at)}{r.resolution_note ? ` — ${r.resolution_note}` : ''}</li>)}
        </ul>
      )}

      <h2 className={h}>Something else?</h2>
      <p className="mb-2 text-sm text-ink-soft">If you think a decision about you was wrong and it isn’t listed above, tell us.</p>
      <AppealForm />
    </div>
  );
}
