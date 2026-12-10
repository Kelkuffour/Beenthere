import Link from 'next/link';
import { requireViewerPage } from '@/server/auth/viewer';
import { searchUsers } from '@/server/services/governance';
import { roleAction, suspendAction } from '@/app/actions/moderation';
import { firstParam } from '@/lib/validation/discovery';
import { Flash } from '@/components/moderation/flash';
import { Hidden, ModButton, ModForm, ModNote, when } from '@/components/moderation/mod-ui';

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewerPage('/moderation/users');
  const q = (firstParam(sp.q) ?? '').slice(0, 40);
  const users = await searchUsers(viewer.id, q);
  const field = 'h-9 rounded-xs border border-line-strong bg-paper-raised px-2 text-sm';
  return (
    <>
      <Flash msg={sp.msg} />
      <form className="mb-6 flex gap-2"><label className="sr-only" htmlFor="uq">Username</label><input id="uq" name="q" defaultValue={q} placeholder="Search usernames" className={field} /><ModButton>Search</ModButton></form>
      <ul className="divide-y divide-line border-y border-line">
        {users.map((u) => (
          <li key={u.id} className="grid gap-3 py-4 text-sm lg:grid-cols-[1fr_auto]">
            <div>
              <p><Link className="link font-medium" href={`/u/${u.username}`}>@{u.username}</Link>{u.display_name ? ` · ${u.display_name}` : ''}{u.role ? <strong className="ml-2 text-laterite">{u.role}</strong> : null}</p>
              <p className="meta">Joined {when(u.created_at)} · {u.posts} posts · {u.reports_against} reports against{u.suspended_until && new Date(u.suspended_until) > new Date() ? ` · suspended until ${when(u.suspended_until)}` : ''}</p>
            </div>
            {u.id !== viewer.id ? (
              <div className="space-y-2">
                <ModForm action={suspendAction}>
                  <Hidden name="userId" value={u.id} />
                  <label className="sr-only" htmlFor={`d-${u.id}`}>Duration</label>
                  <select id={`d-${u.id}`} name="days" className={field} defaultValue="7"><option value="0">Lift suspension</option><option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="3650">Indefinitely</option></select>
                  <ModNote name="reason" placeholder="Reason (shown to the person)" required />
                  <ModButton tone="danger">Apply</ModButton>
                </ModForm>
                {viewer.isAdmin ? (
                  <ModForm action={roleAction}>
                    <Hidden name="userId" value={u.id} />
                    <label className="sr-only" htmlFor={`r-${u.id}`}>Role</label>
                    <select id={`r-${u.id}`} name="role" defaultValue={u.role ?? 'none'} className={field}><option value="none">Member</option><option value="moderator">Moderator</option><option value="admin">Admin</option></select>
                    <ModButton>Set role</ModButton>
                  </ModForm>
                ) : null}
              </div>
            ) : <p className="meta">You</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
