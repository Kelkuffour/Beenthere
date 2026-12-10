import type { Metadata } from 'next';
import { getViewer } from '@/server/auth/viewer';
import { budgetDiscovery } from '@/server/services/discovery';
import { getReference } from '@/server/services/reference';
import { budgetParamsSchema, flattenParams } from '@/lib/validation/discovery';
import { formatMoney, MIN_SPENDING_REPORTS, SPENDING_WINDOW_MONTHS } from '@/lib/domain/money';
import { formatMonthYear } from '@/lib/domain/dates';
import { PlaceRow } from '@/components/place/place-cards';
import { EmptyState, CommunityLabel } from '@/components/ui/misc';

export const metadata: Metadata = {
  title: 'What can I afford?',
  description: 'Find places that fit your budget, based on what people reported actually spending.',
  alternates: { canonical: '/budget' },
};

export default async function BudgetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = budgetParamsSchema.parse(flattenParams(await searchParams));
  const [viewer, ref] = await Promise.all([getViewer(), getReference()]);
  const result = p.budget ? await budgetDiscovery(viewer?.id ?? null, { budget: p.budget, people: p.people ?? 1, citySlug: p.city, categorySlug: p.category }) : null;
  const field = 'h-12 rounded-xs border border-ink/70 bg-paper-raised px-3 text-base';

  return (
    <div className="wrap py-8 md:py-12">
      <div className="max-w-2xl">
        <h1 className="display-lg">What can I afford?</h1>
        <p className="mt-3 text-ink-soft">Tell us your budget. We match it against what visitors reported spending in the last {SPENDING_WINDOW_MONTHS} months — a guide from real visits, not a menu price.</p>
      </div>
      <form action="/budget" className="mt-8 grid max-w-3xl grid-cols-2 gap-3 md:grid-cols-[1fr_8rem_1fr_1fr_auto]">
        <label className="col-span-2 flex flex-col gap-1 text-sm md:col-span-1">Total budget (GH₵)
          <input name="budget" inputMode="decimal" required defaultValue={p.budget?.toString()} placeholder="e.g. 300" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">People
          <input name="people" type="number" min={1} max={50} defaultValue={p.people?.toString() ?? '1'} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">City
          <select name="city" defaultValue={p.city ?? ''} className={field}><option value="">All</option>{ref.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select>
        </label>
        <label className="col-span-2 flex flex-col gap-1 text-sm md:col-span-1">Category
          <select name="category" defaultValue={p.category ?? ''} className={field}><option value="">Anything</option>{ref.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select>
        </label>
        <button className="col-span-2 h-12 self-end rounded-xs bg-ink px-6 text-sm font-medium text-paper hover:bg-ink-soft md:col-span-1">Find places</button>
      </form>

      {result ? (
        <section className="mt-12 max-w-3xl" aria-label="Places within budget">
          <p className="font-display text-xl">
            About {formatMoney(result.perPerson, result.currency)} per person
            {result.matches.length ? ` — ${result.matches.length} place${result.matches.length === 1 ? '' : 's'} where people typically spent that or less.` : '.'}
          </p>
          <div className="mt-2"><CommunityLabel>Based on community spending reports</CommunityLabel></div>
          {result.matches.length === 0 ? (
            <div className="mt-6"><EmptyState title="Nothing confirmed at this budget yet">No place with enough recent reports fits. That doesn’t mean nowhere does — it means not enough people have shared what they spent.</EmptyState></div>
          ) : (
            <div className="mt-6 border-t border-line">
              {result.matches.map((m) => (
                <PlaceRow key={m.id} place={m} aside={
                  <div className="hidden w-44 shrink-0 text-right sm:block">
                    <p className="font-display text-lg tabular-nums">{formatMoney(m.typicalSpend, result.currency)}</p>
                    <p className="meta">typical pp · {formatMoney(m.low, result.currency)}–{formatMoney(m.high, result.currency)}</p>
                    <p className="meta">{m.spendReports} reports · latest {formatMonthYear(m.latestReport)}</p>
                  </div>
                } />
              ))}
            </div>
          )}
          {result.withoutEnoughData > 0 ? (
            <p className="meta mt-6">{result.withoutEnoughData} other place{result.withoutEnoughData === 1 ? '' : 's'} {result.withoutEnoughData === 1 ? 'doesn’t' : 'don’t'} have at least {MIN_SPENDING_REPORTS} recent spending reports yet, so we can’t say. Add what you spent next time you review.</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
