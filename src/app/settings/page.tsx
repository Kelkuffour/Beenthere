import type { Metadata } from 'next';
import Link from 'next/link';
import { requireViewerPage } from '@/server/auth/viewer';
import { getPublicProfile } from '@/server/services/profiles';
import { getReference } from '@/server/services/reference';
import { signOutAction } from '@/app/actions/account';
import { firstParam } from '@/lib/validation/discovery';
import { Notice } from '@/components/ui/misc';
import { AvatarForm, DeleteAccount, ProfileForm } from '@/components/settings/settings-forms';

export const metadata: Metadata = { title: 'Settings', robots: { index: false } };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewerPage('/settings');
  const [profile, ref] = await Promise.all([getPublicProfile(viewer.id, viewer.username), getReference()]);
  const homeSlug = ref.cities.find((c) => c.id === viewer.homeCityId)?.slug ?? '';
  const section = 'grid gap-6 border-t border-line py-10 md:grid-cols-[14rem_1fr]';
  return (
    <div className="wrap max-w-4xl py-8 md:py-12">
      <h1 className="display-lg">Settings</h1>
      <div className="mt-4 space-y-3">
        {firstParam(sp.welcome) ? <Notice tone="success">Welcome to BeenThere. Add a few details about yourself — or skip and start exploring.</Notice> : null}
        {firstParam(sp.password) ? <Notice tone="success">Your password has been changed.</Notice> : null}
        {viewer.suspendedUntil ? <Notice tone="warning">Your account can’t contribute until {new Date(viewer.suspendedUntil).toLocaleDateString('en-GB')}. <Link className="link" href="/settings/notices">See why and appeal</Link>.</Notice> : null}
      </div>
      <section className={`${section} mt-8`} aria-labelledby="s-profile">
        <div><h2 id="s-profile" className="display-sm">Profile</h2><p className="meta mt-1"><Link className="link" href={`/u/${viewer.username}`}>View public profile</Link></p></div>
        <div className="space-y-8">
          <AvatarForm name={viewer.displayName ?? viewer.username} avatarKey={viewer.avatarKey} />
          <ProfileForm cities={ref.cities.map((c) => ({ slug: c.slug, name: c.name }))} initial={{
            username: viewer.username, displayName: viewer.displayName ?? '', bio: profile?.bio ?? '', homeCitySlug: homeSlug,
            visitsPublic: profile?.visitsPublic ?? false, savedPublic: profile?.savedPublic ?? false,
          }} />
        </div>
      </section>
      <section className={section} aria-labelledby="s-mod">
        <h2 id="s-mod" className="display-sm">Moderation</h2>
        <p className="text-sm text-ink-soft">Decisions about your content, reports you made, suggested edits, and appeals. <Link className="link" href="/settings/notices">Open moderation notices</Link></p>
      </section>
      <section className={section} aria-labelledby="s-data">
        <h2 id="s-data" className="display-sm">Your data</h2>
        <div className="space-y-3 text-sm text-ink-soft">
          <p>Download a copy of your profile, posts, reviews, photos (as links), visits, saves, collections, follows and reports as a JSON file.</p>
          <a className="link" href="/api/account/export" download>Download my data</a>
          <p>Read how we handle it in the <Link className="link" href="/privacy">privacy notice</Link>.</p>
        </div>
      </section>
      <section className={section} aria-labelledby="s-session">
        <h2 id="s-session" className="display-sm">Session</h2>
        <form action={signOutAction}><button className="link text-sm">Sign out</button></form>
      </section>
      <section className={section} aria-labelledby="s-delete">
        <h2 id="s-delete" className="display-sm text-danger">Delete account</h2>
        <DeleteAccount username={viewer.username} />
      </section>
    </div>
  );
}
