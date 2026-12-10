import { describe, expect, it } from 'vitest';
import { budgetPerPerson, formatMoney, perPerson, summarizeSpending } from '@/lib/domain/money';
import { decodeCursor, encodeCursor } from '@/lib/domain/cursor';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { aggregateLatestPerReviewer, bayesianAverage } from '@/lib/domain/ratings';
import { slugify } from '@/lib/domain/names';
import { formatDate, timeAgo } from '@/lib/domain/dates';

describe('money & spending', () => {
  it('formats cedis', () => {
    expect(formatMoney(150, 'GHS')).toBe('GH₵150');
    expect(formatMoney(1250.5, 'GHS')).toBe('GH₵1,251');
    expect(formatMoney(12.5, 'GHS')).toBe('GH₵12.50');
  });
  it('per-person and budget maths', () => {
    expect(perPerson(300, 4)).toBe(75);
    expect(budgetPerPerson(500, 3)).toBe(166.66);
    expect(() => perPerson(100, 0)).toThrow();
    expect(() => budgetPerPerson(-1, 2)).toThrow();
  });
  it('summarises spending with percentiles and flags insufficient data', () => {
    expect(summarizeSpending([]).sufficient).toBe(false);
    const one = summarizeSpending([{ perPerson: 80, visitDate: '2026-11-01' }]);
    expect(one).toMatchObject({ reports: 1, median: 80, sufficient: false });
    const many = summarizeSpending([
      { perPerson: 50, visitDate: '2026-01-01' }, { perPerson: 100, visitDate: '2026-06-01' },
      { perPerson: 150, visitDate: '2026-03-01' }, { perPerson: 200, visitDate: '2026-02-01' },
    ]);
    expect(many).toMatchObject({ reports: 4, median: 125, low: 87.5, high: 162.5, latest: '2026-06-01', sufficient: true });
  });
});

describe('ratings', () => {
  it('counts each reviewer once, using their latest visit', () => {
    const r = aggregateLatestPerReviewer([
      { userId: 'a', rating: 1, visitDate: '2026-01-01', createdAt: '2026-01-02T00:00:00Z' },
      { userId: 'a', rating: 5, visitDate: '2026-05-01', createdAt: '2026-05-02T00:00:00Z' },
      { userId: 'a', rating: 5, visitDate: '2026-06-01', createdAt: '2026-06-02T00:00:00Z' },
      { userId: 'b', rating: 3, visitDate: '2026-02-01', createdAt: '2026-02-02T00:00:00Z' },
    ]);
    expect(r).toEqual({ average: 4, reviewers: 2 });
  });
  it('bayesian average pulls small samples toward the prior', () => {
    expect(bayesianAverage(5, 1)).toBeLessThan(bayesianAverage(4.7, 50));
    expect(bayesianAverage(null, 0)).toBe(3.6);
  });
});

describe('cursors', () => {
  it('round-trips and rejects garbage', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(decodeCursor(encodeCursor('2026-01-01T00:00:00Z', id))).toEqual({ sortKey: '2026-01-01T00:00:00Z', id });
    expect(decodeCursor(encodeCursor(4.25, id))).toEqual({ sortKey: 4.25, id });
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(Buffer.from(JSON.stringify(['x', "1'; drop table x"])).toString('base64url'))).toBeNull();
  });
});

describe('safe redirects', () => {
  it.each([
    ['/places/abc?x=1', '/places/abc?x=1'],
    ['https://evil.com', '/'],
    ['//evil.com/path', '/'],
    ['/\\evil.com', '/'],
    ['javascript:alert(1)', '/'],
    ['/ok\n', '/'],
    [null, '/'],
  ])('%s → %s', (input, expected) => {
    expect(safeRedirectPath(input as string | null)).toBe(expected);
  });
});

describe('slugs & dates', () => {
  it('slugify', () => {
    expect(slugify("Auntie Muni's Waakye — Osu")).toBe('auntie-munis-waakye-osu');
    expect(slugify('!!!')).toBe('place');
  });
  it('formats dates without timezone drift', () => {
    expect(formatDate('2026-03-01')).toBe('1 Mar 2026');
    expect(timeAgo(new Date(Date.now() - 3 * 86400_000))).toBe('3 days ago');
  });
});
