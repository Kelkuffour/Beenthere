import Link from 'next/link';
import { requireViewerPage } from '@/server/auth/viewer';
import { listDuplicateQueue } from '@/server/services/governance';
import { mergeAction, submissionAction } from '@/app/actions/moderation';
import { Flash } from '@/components/moderation/flash';
import { Hidden, ModButton, ModForm, ModNote, when } from '@/components/moderation/mod-ui';

export default async function DuplicatesQueue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewerPage('/moderation/duplicates');
  const q = await listDuplicateQueue(viewer.id);
  const field = 'h-9 rounded-xs border border-line-strong bg-paper-raised px-2 text-sm';
  return (
    <div className="space-y-12">
      <Flash msg={sp.msg} />
      <section>
        <h2 className="display-sm">Merge two places</h2>
        <p className="meta mt-1 mb-4">Everything on the duplicate — photos, reviews, visits, saves, collection entries, aliases — moves to the place you keep. The duplicate’s URL redirects. The earliest founder is credited. Logged and reversible only by hand, so double-check.</p>
        <ModForm action={mergeAction} className="grid max-w-3xl gap-2 sm:grid-cols-2">
          <label className="text-sm">Duplicate (will be merged away)<input name="source" required placeholder="URL or slug" className={`${field} mt-1 w-full`} /></label>
          <label className="text-sm">Place to keep<input name="target" required placeholder="URL or slug" className={`${field} mt-1 w-full`} /></label>
          <label className="text-sm sm:col-span-2">Reason<input name="reason" required maxLength={500} className={`${field} mt-1 w-full`} /></label>
          <div><ModButton tone="danger">Merge</ModButton></div>
        </ModForm>
      </section>

      <section>
        <h2 className="display-sm mb-3">Sent for review by contributors</h2>
        {q.submissions.length === 0 ? <p className="meta">None waiting.</p> : (
          <ul className="divide-y divide-line border-y border-line">
            {q.submissions.map((s) => (
              <li key={s.id} className="space-y-2 py-4 text-sm">
                <p><strong>{s.submitted_name}</strong> · by {s.username ? `@${s.username}` : 'deleted account'} · {when(s.created_at)}</p>
                <p>Blocked as the same as: {s.candidates.map((c) => <Link key={c.slug} className="link mr-2" href={`/places/${c.slug}`} target="_blank">{c.name}</Link>)}</p>
                {typeof s.payload.reviewNote === 'string' ? <p><span className="meta">Contributor says:</span> {s.payload.reviewNote}</p> : null}
                <p className="meta">Area: {String(s.payload.area ?? '')} · {String(s.payload.address ?? '')} · pin {Number(s.payload.lat).toFixed(5)}, {Number(s.payload.lng).toFixed(5)}</p>
                <ModForm action={submissionAction}>
                  <Hidden name="submissionId" value={s.id} /><ModNote />
                  <ModButton name="decision" value="reject">Same place — reject</ModButton>
                  <ModButton name="decision" value="approve" tone="primary">Different place — publish</ModButton>
                </ModForm>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="display-sm mb-3">Reported as duplicates</h2>
        {q.reported.length === 0 ? <p className="meta">None.</p> : (
          <ul className="divide-y divide-line border-y border-line text-sm">
            {q.reported.map((r) => (
              <li key={r.id} className="py-3"><Link className="link" href={`/places/${r.slug}`}>{r.name}</Link> → {r.dup_slug ? <Link className="link" href={`/places/${r.dup_slug}`}>{r.dup_name}</Link> : <span className="text-ink-muted">unspecified</span>}{r.details ? <span className="text-ink-soft"> — {r.details}</span> : null}</li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="display-sm mb-3">Possible duplicates found by the system</h2>
        <p className="meta mb-3">Pairs of active places with similar names close together. Many are legitimate neighbours or branches.</p>
        {q.pairs.length === 0 ? <p className="meta">None found.</p> : (
          <table className="w-full max-w-4xl text-sm">
            <thead><tr className="text-left text-ink-muted"><th className="py-1 font-normal">Place A</th><th className="py-1 font-normal">Place B</th><th className="py-1 font-normal">Distance</th><th className="py-1 font-normal">Name similarity</th></tr></thead>
            <tbody>
              {q.pairs.map((p) => (
                <tr key={`${p.a_id}${p.b_id}`} className="border-t border-line">
                  <td className="py-2"><Link className="link" href={`/places/${p.a_slug}`}>{p.a_name}</Link></td>
                  <td className="py-2"><Link className="link" href={`/places/${p.b_slug}`}>{p.b_name}</Link></td>
                  <td className="py-2 tabular-nums">{Math.round(p.distance_m)} m</td>
                  <td className="py-2 tabular-nums">{Number(p.name_similarity).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2 className="display-sm mb-3">Created despite a likely match (last 30 days)</h2>
        {q.overrides.length === 0 ? <p className="meta">None.</p> : (
          <ul className="divide-y divide-line border-y border-line text-sm">
            {q.overrides.map((o) => (
              <li key={o.id} className="py-3">{o.slug ? <Link className="link" href={`/places/${o.slug}`}>{o.submitted_name}</Link> : o.submitted_name} · {when(o.created_at)} · similar to {o.candidates.map((c) => <Link key={c.slug} className="link mr-2" href={`/places/${c.slug}`}>{c.name}</Link>)}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
