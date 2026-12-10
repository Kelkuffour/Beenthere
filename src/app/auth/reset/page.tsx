import type { Metadata } from 'next';
import { requireViewerPage } from '@/server/auth/viewer';
import { AuthShell } from '@/components/auth/auth-shell';
import { NewPasswordForm } from '@/components/auth/auth-forms';

export const metadata: Metadata = { title: 'Choose a new password', robots: { index: false } };

export default async function ResetPage() {
  await requireViewerPage('/auth/reset');
  return <AuthShell title="New password" intro="Choose a new password for your account."><NewPasswordForm /></AuthShell>;
}
