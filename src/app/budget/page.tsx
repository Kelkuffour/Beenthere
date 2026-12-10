import type { Metadata } from 'next';
import { getViewer } from '@/server/auth/viewer';
import { budgetDiscovery } from '@/server/services/discovery';
import { getReference } from '@/server/services/reference';
import { budgetParamsSchema, flattenParams } from '@/lib/validation/discovery';
import { formatMoney, MIN_SPENDING_REPORTS, SPENDING_WINDOW_MONTHS } from '@/lib/domain/money';
import { formatMonthYear } from '@/lib/domain/dates';
import { PlaceCard } from '@/components/place/place-cards';
import { EmptyState, CommunityLabel } from '@/components/ui/misc';
import { Input, Select } from '@/components/ui/field';
import { Button, ButtonLink } from '@/components/ui/button';
import { DiscoverNav } from '@/components/layout/header-link';

export const metadata: Metadata = {
  title: 'What can I afford?',
  description: 'Find places that fit your budget, based on what people reported actually spending.',
  alternates: { canonical: '/budget' },
};

export default async function BudgetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = budgetParamsSchema.parse(flattenParams(await searchParams));
  const [viewer, ref] = await Promise.all([getViewer(), getReference()]);
  const result = p.budget ? await budgetDiscovery(viewer?.id ?? null, { budget: p.budget, people: p.people ?? 1, citySlug: p.city, categorySlug: p.category }) : null;

  return (
    <div className="wrap">
      <div className="pt-4 md:pt-6"><DiscoverNav /></div>
      <header className="max-w-2xl pt-8 md:pt-12">
        <h1 className="display-lg">What can I afford?</h1>
        <p className="mt-2 text-ink-muted">Your budget, matched against what visitors reported spending in the last {SPENDING_WINDOW_MONTHS} months. A guide from real visits, not a menu price.</p>
      </header>
      <form action="/budget" className="mt-8 grid max-w-4xl grid-cols-2 items-end gap-3 rounded-panel border border-line bg-surface p-4 md:grid-cols-[1.3fr_0.7fr_1fr_1fr_auto] md:p-5">
        <div className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
          <label htmlFor="b-budget" className="text-sm font-medium">Total budget</label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-muted">GH₵</span>
            <Input id="b-budget" name="budget" inputMode="decimal" required defaultValue={p.budget?.toString()} placeholder="300" className="pl-12" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="b-people" className="text-sm font-medium">People</label>
          <Input id="b-people" name="people" type="number" min={1} max={50} defaultValue={p.people?.toString() ?? '1'} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="b-city" className="text-sm font-medium">City</label>
          <Select id="b-city" name="city" defaultValue={p.city ?? ''}><option value="">All</option>{ref.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select>
        </div>
        <div className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
          <label htmlFor="b-cat" className="text-sm font-medium">Category</label>
          <Select id="b-cat" name="category" defaultValue={p.category ?? ''}><option value="">Anything</option>{ref.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</Select>
        </div>
        <Button className="col-span-2 md:col-span-1">Find places</Button>
      </form>

      {result ? (
        <section className="mt-12" aria-label="Places within budget">
          <h2 className="display-md">About {formatMoney(result.perPerson, result.currency)} per person</h2>
          <p className="mt-1 text-ink-muted">
            {result.matches.length ? `${result.matches.length} place${result.matches.length === 1 ? '' : 's'} where people typically spent that or less.` : 'No confirmed matches yet.'}
          </p>
          <CommunityLabel>Based on community spending reports</CommunityLabel>
          {result.matches.length === 0 ? (
            <EmptyState className="mt-8" title="Nothing confirmed at this budget yet." action={<ButtonLink href="/contribute" variant="secondary">Share what you spent</ButtonLink>}>
              No place with enough recent reports fits. That doesn’t mean nowhere does; it means not enough people have shared what they spent.
            </EmptyState>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
              {result.matches.map((m, i) => (
                <PlaceCard key={m.id} place={m} aspect="4/3" priority={i < 4} sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw" headingLevel="h3" note={
                  <span className="block">
                    <span className="font-semibold text-ink tabular">{formatMoney(m.typicalSpend, result.currency)}</span> typical
                    <span className="meta block">Most {formatMoney(m.low, result.currency)} to {formatMoney(m.high, result.currency)} · {m.spendReports} reports, latest {formatMonthYear(m.latestReport)}</span>
                  </span>
                } />
              ))}
            </div>
          )}
          {result.withoutEnoughData > 0 ? (
            <p className="meta mt-10 max-w-2xl">{result.withoutEnoughData} other place{result.withoutEnoughData === 1 ? '' : 's'} {result.withoutEnoughData === 1 ? 'doesn’t' : 'don’t'} have at least {MIN_SPENDING_REPORTS} recent spending reports yet, so we can’t say. Add what you spent next time you review.</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
