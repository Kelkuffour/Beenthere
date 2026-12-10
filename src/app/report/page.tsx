import type { Metadata } from 'next';
import Link from 'next/link';
import { getViewer } from '@/server/auth/viewer';
import { describeReportTarget } from '@/server/services/governance';
import { firstParam } from '@/lib/validation/discovery';
import { REPORT_TARGETS, type ReportTarget } from '@/lib/validation/social';
import { ReportForm } from '@/components/report/report-form';

export const metadata: Metadata = { title: 'Report a problem', robots: { index: false } };

export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const type = firstParam(sp.type);
  const id = firstParam(sp.id) ?? '';
  const viewer = await getViewer();
  const valid = (REPORT_TARGETS as readonly string[]).includes(type ?? '');
  const target = valid ? await describeReportTarget(viewer?.id ?? null, type!, id) : null;

  return (
    <div className="wrap max-w-2xl py-8 md:py-12">
      <h1 className="display-lg">Report a problem</h1>
      {target ? (
        <>
          <p className="mt-3 text-ink-soft">You’re reporting: <Link className="link" href={target.href}>{target.label}</Link></p>
          <p className="meta mt-1 mb-8">Reports are confidential. The person you report isn’t told who reported them.</p>
          <ReportForm targetType={type as ReportTarget} targetId={id} signedIn={Boolean(viewer)} />
        </>
      ) : (
        <div className="prose-bt mt-4 space-y-4">
          <p>To report a place, photo, review or profile, use the <strong>Report</strong> link next to it — that tells us exactly what you mean.</p>
          <p>For copyright or privacy requests about something you can’t find a link for, or anything urgent, read the <Link className="link" href="/guidelines#reporting">reporting section of our guidelines</Link>.</p>
        </div>
      )}
    </div>
  );
}
