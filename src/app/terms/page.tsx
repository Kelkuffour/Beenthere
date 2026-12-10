import type { Metadata } from 'next';
import Link from 'next/link';
import { DocPage } from '@/components/ui/doc-page';

export const metadata: Metadata = { title: 'Terms of use', alternates: { canonical: '/terms' } };

export default function TermsPage() {
  return (
    <DocPage title="Terms of use" updated="10 December 2026">
      <h2>Using BeenThere</h2>
      <p>You can browse without an account. To contribute you must create an account, be at least 13 years old (or the minimum age for online services where you live), and follow the <Link className="link" href="/guidelines">community guidelines</Link>.</p>
      <h2>Your content</h2>
      <p>You keep ownership of the photos and text you post. By posting, you give BeenThere a worldwide, non-exclusive, royalty-free licence to host, resize, display and distribute that content on the service and in links shared from it, for as long as it remains on BeenThere. You confirm you have the rights to everything you upload.</p>
      <p>When you delete content or your account, we stop displaying it; copies may persist briefly in backups.</p>
      <h2>Places are not owned</h2>
      <p>Place profiles belong to the community. Being the first to add a place is recognised on its page but gives no control over it. Businesses don’t pay to appear or to change their rating.</p>
      <h2>Information is community-reported</h2>
      <p>Ratings, opening hours and spending figures come from contributors and may be out of date or wrong. Check important details with the place directly.</p>
      <h2>Moderation</h2>
      <p>We may hide or remove content, merge duplicate places, and suspend accounts that break these terms or the guidelines. You’ll be told why and can appeal from <Link className="link" href="/settings/notices">Moderation notices</Link>.</p>
      <h2>Liability</h2>
      <p>The service is provided as is. To the extent the law allows, we aren’t liable for losses arising from reliance on community content or from visiting places listed here.</p>
      <h2>Changes</h2>
      <p>We’ll update this page if these terms change and note the date above. Significant changes will be announced on the site.</p>
    </DocPage>
  );
}
