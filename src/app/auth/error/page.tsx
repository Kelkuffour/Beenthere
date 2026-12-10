import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Link expired', robots: { index: false } };

export default function AuthErrorPage() {
  return (
    <div className="wrap max-w-lg py-16">
      <h1 className="display-lg">That link didn’t work</h1>
      <p className="mt-4 text-ink-soft">Email links expire after a while and can only be used once. Request a fresh one and open it on this device.</p>
      <p className="mt-6 flex gap-6"><Link className="link" href="/login">Sign in</Link><Link className="link" href="/login?mode=reset">Reset password</Link></p>
    </div>
  );
}
