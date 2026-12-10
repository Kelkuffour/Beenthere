import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer } from '@/server/auth/viewer';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { firstParam } from '@/lib/validation/discovery';
import { AuthShell } from '@/components/auth/auth-shell';
import { SignUpForm } from '@/components/auth/auth-forms';

export const metadata: Metadata = { title: 'Create an account', robots: { index: false } };

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeRedirectPath(firstParam(sp.next), '/');
  if (await getViewer()) redirect(next);
  return (
    <AuthShell title="Join BeenThere" intro="An account lets you add places, photos and reviews, and keep your own saved lists."
      footer={<>Already have an account? <Link className="link" href={`/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}>Sign in</Link></>}>
      <SignUpForm next={next} />
    </AuthShell>
  );
}
