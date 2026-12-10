import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from '../supabase/server';
import { verifyAccessToken } from './jwt';
import { asUser } from '../db/client';
import { AppError } from '../errors';

export interface Viewer {
  id: string;
  username: string;
  displayName: string | null;
  avatarKey: string | null;
  homeCityId: number | null;
  onboarded: boolean;
  isModerator: boolean;
  isAdmin: boolean;
  suspendedUntil: string | null;
}

/** The signed-in user for this request, verified server-side, or null. Memoised per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  let token: string | undefined;
  try {
    const supabase = await supabaseServer();
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token;
  } catch {
    return null;
  }
  if (!token) return null;
  const verified = await verifyAccessToken(token);
  if (!verified) return null;

  return asUser(verified.userId, async (tx) => {
    const [row] = await tx<
      { id: string; username: string; display_name: string | null; avatar_key: string | null; home_city_id: number | null; onboarded: boolean; role: string | null; suspended_until: Date | null }[]
    >`select p.id, p.username::text, p.display_name, p.avatar_key, p.home_city_id, p.onboarded, r.role, m.suspended_until
        from profiles p
        left join user_roles r on r.user_id = p.id
        left join account_moderation m on m.user_id = p.id and m.suspended_until > now()
       where p.id = ${verified.userId}`;
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarKey: row.avatar_key,
      homeCityId: row.home_city_id,
      onboarded: row.onboarded,
      isModerator: row.role === 'moderator' || row.role === 'admin',
      isAdmin: row.role === 'admin',
      suspendedUntil: row.suspended_until ? row.suspended_until.toISOString() : null,
    };
  });
});

/** For pages: redirect to sign-in when signed out. */
export async function requireViewerPage(nextPath: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return viewer;
}

/** For actions: throw when signed out or suspended. */
export async function requireContributor(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new AppError('unauthorized', 'Please sign in to continue.');
  if (viewer.suspendedUntil) throw new AppError('forbidden', 'Your account is suspended from contributing right now.');
  return viewer;
}

export async function requireModerator(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer?.isModerator) throw new AppError('forbidden', 'Moderators only.');
  return viewer;
}
