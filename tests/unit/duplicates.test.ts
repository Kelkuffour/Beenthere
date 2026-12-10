import { describe, expect, it } from 'vitest';
import { assessDuplicates, distanceMeters, nameScore, undismissedLikely, type PlaceForMatching } from '@/lib/domain/duplicates';
import { acronym, coreName, normalizeName, trigramSimilarity } from '@/lib/domain/names';

const RESTAURANT = 1;
const BAR = 3;
// KFC Oxford Street, Osu (approximate coordinates for testing)
const kfcOxford = { id: '00000000-0000-4000-8000-000000000001', name: 'KFC Oxford Street', categoryId: RESTAURANT,
  lat: 5.556, lng: -0.183, city: 'Accra', area: 'Osu', address: 'Oxford Street' } satisfies PlaceForMatching & { id: string };

/** Move a point north by `m` metres. */
const north = (p: { lat: number; lng: number }, m: number) => ({ lat: p.lat + m / 111_320, lng: p.lng });

describe('normalisation', () => {
  it('strips accents, punctuation and apostrophes; maps & and Akan letters', () => {
    expect(normalizeName("McDonald's & Café Ɔdɔ  Osu!")).toBe('mcdonalds and cafe odo osu');
    expect(normalizeName('KFC — Oxford St.')).toBe('kfc oxford st');
  });
  it('keeps non-Latin scripts rather than erasing them', () => {
    expect(normalizeName('東京タワー')).toBe('東京タワー');
  });
  it('core name removes location and generic words', () => {
    expect(coreName('KFC Osu', { area: 'Osu', city: 'Accra' })).toBe('kfc');
    expect(coreName('KFC Oxford Street', { area: 'Osu', address: 'Oxford Street' })).toBe('kfc');
    expect(coreName('Kentucky Fried Chicken Osu', { area: 'Osu' })).toBe('kentucky fried chicken');
    expect(coreName('The Osu', { area: 'Osu' })).toBe('osu');
  });
  it('acronyms and pg_trgm-compatible similarity', () => {
    expect(acronym('kentucky fried chicken')).toBe('kfc');
    expect(acronym('kfc')).toBeNull();
    expect(trigramSimilarity('word', 'word')).toBe(1);
    // pg_trgm: similarity('word','two words') = 0.36363637
    expect(trigramSimilarity('word', 'two words')).toBeCloseTo(0.3636, 3);
  });
});

describe('duplicate scoring — examples from the product brief', () => {
  it('"KFC Osu" 40 m away is the same place', () => {
    const r = assessDuplicates({ name: 'KFC Osu', categoryId: RESTAURANT, ...north(kfcOxford, 40), city: 'Accra', area: 'Osu' }, [kfcOxford]);
    expect(r.verdict).toBe('same');
    expect(r.matches[0]?.id).toBe(kfcOxford.id);
  });
  it('"Kentucky Fried Chicken Osu" 60 m away is the same place (acronym)', () => {
    const r = assessDuplicates({ name: 'Kentucky Fried Chicken Osu', categoryId: RESTAURANT, ...north(kfcOxford, 60), city: 'Accra', area: 'Osu' }, [kfcOxford]);
    expect(r.verdict).toBe('same');
  });
  it('another KFC branch 1.2 km away is only a likely match that the user can dismiss', () => {
    const input = { name: 'KFC Osu', categoryId: RESTAURANT, ...north(kfcOxford, 1200), city: 'Accra', area: 'Osu' };
    const r = assessDuplicates(input, [kfcOxford]);
    expect(r.verdict).toBe('likely');
    expect(undismissedLikely(r, [kfcOxford.id])).toHaveLength(0);
  });
  it('a KFC branch far away is not a duplicate', () => {
    const r = assessDuplicates({ name: 'KFC Spintex', categoryId: RESTAURANT, ...north(kfcOxford, 9000), city: 'Accra', area: 'Spintex' }, [kfcOxford]);
    expect(r.verdict).toBe('none');
  });
  it('nearby businesses with different names are never duplicates', () => {
    const bloom = { id: '00000000-0000-4000-8000-000000000002', name: 'Bloom Bar', categoryId: BAR, lat: 5.557, lng: -0.182, area: 'Osu' };
    const r = assessDuplicates({ name: 'Skybar 25', categoryId: BAR, ...north(bloom, 15), area: 'Osu' }, [bloom]);
    expect(r.verdict).toBe('none');
  });
  it('same name at the same spot but a different category is likely, not blocked', () => {
    const r = assessDuplicates({ name: 'KFC Osu', categoryId: BAR, ...north(kfcOxford, 20), area: 'Osu' }, [kfcOxford]);
    expect(r.verdict).toBe('likely');
  });
  it('matches through aliases (e.g. a previous name kept after a merge or rename)', () => {
    const renamed = { ...kfcOxford, id: '00000000-0000-4000-8000-000000000003', name: 'Chicken House', aliases: ['Papaye Osu'] };
    const r = assessDuplicates({ name: 'Papaye', categoryId: RESTAURANT, ...north(kfcOxford, 30), area: 'Osu' }, [renamed]);
    expect(r.verdict).toBe('same');
  });
  it('a shared external identifier is always the same place', () => {
    const withId = { ...kfcOxford, externalIds: [{ provider: 'osm', externalId: 'node/123' }] };
    const r = assessDuplicates({ name: 'Totally different', categoryId: BAR, lat: 6, lng: -1, externalIds: [{ provider: 'osm', externalId: 'node/123' }] }, [withId]);
    expect(r.verdict).toBe('same');
  });
  it('typos close by are likely matches', () => {
    const buka = { id: '00000000-0000-4000-8000-000000000004', name: 'Buka Restaurant', categoryId: RESTAURANT, lat: 5.56, lng: -0.18, area: 'Osu' };
    expect(nameScore('Bukka', {}, 'Buka Restaurant', {})).toBeGreaterThan(0.4);
    const r = assessDuplicates({ name: 'Buka Resturant', categoryId: RESTAURANT, ...north(buka, 200), area: 'Osu' }, [buka]);
    expect(r.verdict).not.toBe('none');
  });
  it('haversine distance is accurate', () => {
    expect(distanceMeters({ lat: 5.556, lng: -0.183 }, north({ lat: 5.556, lng: -0.183 }, 1000))).toBeCloseTo(1000, -1);
  });
});
