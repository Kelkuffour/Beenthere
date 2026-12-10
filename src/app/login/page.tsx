import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer } from '@/server/auth/viewer';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { firstParam } from '@/lib/validation/discovery';
import { AuthShell } from '@/components/auth/auth-shell';
import { SignInForm } from '@/components/auth/auth-forms';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeRedirectPath(firstParam(sp.next));
  if (await getViewer()) redirect(next);
  return (
    <AuthShell title="Sign in" intro="Welcome back."
      footer={<>New here? <Link className="link" href={`/signup${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link> — browsing never needs one.</>}>
      <SignInForm next={next} initialMode={firstParam(sp.mode) === 'reset' ? 'reset' : firstParam(sp.mode) === 'link' ? 'link' : 'password'} />
    </AuthShell>
  );
}
