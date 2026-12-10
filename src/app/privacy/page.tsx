import type { Metadata } from 'next';
import Link from 'next/link';
import { DocPage } from '@/components/ui/doc-page';

export const metadata: Metadata = { title: 'Privacy notice', alternates: { canonical: '/privacy' } };

export default function PrivacyPage() {
  return (
    <DocPage title="Privacy notice" updated="10 December 2026"
      intro={<p>What we collect, why, and the choices you have. Plain language first; ask us if anything is unclear.</p>}>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your email address and a password (stored by our authentication provider, hashed). Your email is never shown publicly.</li>
        <li><strong>Profile:</strong> username, optional display name, bio, home city and profile photo.</li>
        <li><strong>Contributions:</strong> places you add, photos, reviews, ratings, visit dates and spending reports. These are public and credited to your username.</li>
        <li><strong>Private activity:</strong> saved places, private collections, and places you’ve marked as visited (private unless you make them public in Settings).</li>
        <li><strong>Reports and appeals</strong> you send, and moderation decisions about your content.</li>
        <li><strong>Technical data:</strong> a hashed form of your IP address and counters used for rate limiting and abuse prevention, kept for a short period.</li>
      </ul>
      <h2>Photos and location</h2>
      <p>Before a photo is stored we re-encode it and strip all embedded metadata, including GPS coordinates, camera serial numbers and timestamps. We only ask for your device location when you press “Use my location” or “Near me”, and we don’t store it — it’s used for that one request.</p>
      <h2>Why we use it</h2>
      <ul>
        <li>To run the service you asked for (showing places, crediting contributions, keeping your saved lists).</li>
        <li>To keep the community safe: preventing spam, duplicate places and abuse, and handling reports.</li>
      </ul>
      <p>We don’t sell personal data, show third-party ads, or use your activity to profile you for advertisers.</p>
      <h2>Who processes it</h2>
      <p>We use a database, authentication and file-storage provider (Supabase), a hosting provider (Vercel) and a map tile provider (OpenStreetMap-based tiles). Map tiles are requested by your browser directly from the tile provider.</p>
      <h2>Your choices and rights</h2>
      <ul>
        <li><strong>Download your data</strong> any time from <Link className="link" href="/settings">Settings</Link>.</li>
        <li><strong>Correct</strong> your profile, or edit and delete your reviews and posts.</li>
        <li><strong>Delete your account</strong> from Settings. Your profile, photos, reviews, saves and collections are deleted. Places you added stay (without your name) so other people’s contributions aren’t lost.</li>
        <li>You can object to or ask about our processing by reporting through the site; you may also contact the Data Protection Commission of Ghana.</li>
      </ul>
      <h2>Retention</h2>
      <p>We keep your data while your account exists. Moderation records are kept to protect the community and may retain a reference to removed content for audit purposes. Unused photo uploads are deleted automatically after a day.</p>
      <h2>Cookies</h2>
      <p>We use only the cookies needed to keep you signed in. No analytics or advertising cookies.</p>
    </DocPage>
  );
}
