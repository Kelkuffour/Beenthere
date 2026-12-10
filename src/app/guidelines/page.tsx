import type { Metadata } from 'next';
import Link from 'next/link';
import { DocPage } from '@/components/ui/doc-page';

export const metadata: Metadata = { title: 'Community guidelines', description: 'How to contribute places, photos and reviews to BeenThere.', alternates: { canonical: '/guidelines' } };

export default function GuidelinesPage() {
  return (
    <DocPage title="Community guidelines" updated="10 December 2026"
      intro={<p>BeenThere works because what you see came from people who actually went. These guidelines keep it that way.</p>}>
      <h2>Share real visits</h2>
      <ul>
        <li>Review places you visited yourself. One review per visit — you can add another after a later visit, and only your latest counts towards the rating.</li>
        <li>Be specific: what you did, ordered or noticed, and when. Specific beats glowing.</li>
        <li>Don’t review a business you own, work for, or compete with, and don’t accept anything in exchange for a review. Paid or incentivised reviews are removed.</li>
      </ul>
      <h2>Photos</h2>
      <ul>
        <li>Post photos you took, or that you have permission to share. Screenshots from social media, websites or menus you didn’t photograph will be removed.</li>
        <li>Photos should show the place: entrance, interior, food, menus, views, facilities. No selfies-as-the-subject, memes or adverts.</li>
        <li>Respect people. Avoid close-ups of strangers, and remove a photo if someone asks you to. Never post anyone’s personal documents, number plates in sensitive contexts, or children who could be identified without a parent’s consent.</li>
        <li>We remove location data from your photos automatically.</li>
      </ul>
      <h2>Adding places</h2>
      <ul>
        <li>Each place has one profile. Search first; if it exists, add your photos and review there.</li>
        <li>Different branches are different places — pin each at its own entrance.</li>
        <li>Being first to add a place earns a credit on its page. It doesn’t give you control over the place, its photos or its reviews.</li>
        <li>Don’t add homes, private addresses, or places that don’t exist.</li>
      </ul>
      <h2>Spending</h2>
      <ul>
        <li>Share what you actually paid and how many people it covered. It’s shown as a community report, never as an official price.</li>
      </ul>
      <h2>Be decent</h2>
      <ul>
        <li>No harassment, hate, threats, or personal attacks on staff or other contributors.</li>
        <li>No spam, promotion, links to sell things, or copy-pasted content.</li>
        <li>Criticism is welcome — keep it about the experience, not the person.</li>
      </ul>
      <h2 id="reporting">Reporting and what happens next</h2>
      <p>Use <strong>Report</strong> next to any place, photo, review or profile. Reports are confidential. Moderators may hide or remove content, merge duplicate places, or suspend accounts. Every decision is logged, and the person affected can see the reason under <Link className="link" href="/settings/notices">Moderation notices</Link> and appeal it.</p>
      <p>Copyright owners and people who appear in photos can report directly from the photo, even without an account — we’ll ask for an email to follow up.</p>
    </DocPage>
  );
}
