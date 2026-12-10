/**
 * Duplicate-place scoring. See docs/04-duplicate-prevention.md for the rules
 * and worked examples. Pure and deterministic: the server runs it inside a
 * locked transaction; the client preview runs the same code.
 */
import { acronym, coreName, normalizeName, trigramSimilarity, type PlaceContext } from './names';

export type DuplicateVerdict = 'same' | 'likely' | 'none';

export interface PlaceForMatching extends PlaceContext {
  id?: string;
  name: string;
  categoryId: number;
  lat: number;
  lng: number;
  aliases?: string[];
  externalIds?: { provider: string; externalId: string }[];
}

export interface CandidateMatch {
  id: string;
  verdict: Exclude<DuplicateVerdict, 'none'>;
  nameScore: number;
  distanceM: number;
  reason: string;
}

export const THRESHOLDS = {
  sameDistanceM: 120,
  sameNameScore: 0.9,
  likelyStrongNameDistanceM: 1500,
  likelyNameScore: 0.55,
  likelyDistanceM: 400,
  addressNameScore: 0.35,
} as const;

/** Great-circle distance in metres (haversine). */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371008.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Best similarity between two names, each interpreted in its own place context. */
export function nameScore(a: string, aCtx: PlaceContext, b: string, bCtx: PlaceContext): number {
  const fullA = normalizeName(a);
  const fullB = normalizeName(b);
  if (!fullA || !fullB) return 0;
  if (fullA === fullB) return 1;
  const coreA = coreName(a, aCtx);
  const coreB = coreName(b, bCtx);
  if (coreA === coreB) return 1;
  let score = Math.max(trigramSimilarity(fullA, fullB), trigramSimilarity(coreA, coreB));
  const acrA = acronym(coreA);
  const acrB = acronym(coreB);
  if ((acrA && acrA === coreB.replace(/ /g, '')) || (acrB && acrB === coreA.replace(/ /g, ''))) {
    score = Math.max(score, 0.95);
  }
  return Math.round(score * 1000) / 1000;
}

export function scoreCandidate(input: PlaceForMatching, existing: PlaceForMatching & { id: string }): CandidateMatch | null {
  const distanceM = Math.round(distanceMeters(input, existing));

  const sharedExternal = (input.externalIds ?? []).some((x) =>
    (existing.externalIds ?? []).some((y) => y.provider === x.provider && y.externalId === x.externalId),
  );
  if (sharedExternal) {
    return { id: existing.id, verdict: 'same', nameScore: 1, distanceM, reason: 'Same external place identifier' };
  }

  const inputCtx = { city: input.city, area: input.area, address: input.address };
  const existingCtx = { city: existing.city, area: existing.area, address: existing.address };
  let score = nameScore(input.name, inputCtx, existing.name, existingCtx);
  for (const alias of existing.aliases ?? []) {
    score = Math.max(score, nameScore(input.name, inputCtx, alias, existingCtx));
  }

  const sameCategory = input.categoryId === existing.categoryId;

  if (score >= THRESHOLDS.sameNameScore && distanceM <= THRESHOLDS.sameDistanceM && sameCategory) {
    return { id: existing.id, verdict: 'same', nameScore: score, distanceM, reason: 'Same name at the same spot' };
  }
  if (score >= THRESHOLDS.sameNameScore && distanceM <= THRESHOLDS.likelyStrongNameDistanceM) {
    return {
      id: existing.id,
      verdict: 'likely',
      nameScore: score,
      distanceM,
      reason: distanceM <= THRESHOLDS.sameDistanceM ? 'Same name right here' : 'Same name nearby — maybe another branch',
    };
  }
  if (score >= THRESHOLDS.likelyNameScore && distanceM <= THRESHOLDS.likelyDistanceM) {
    return { id: existing.id, verdict: 'likely', nameScore: score, distanceM, reason: 'Similar name close by' };
  }
  const inputAddr = normalizeName(input.address);
  if (inputAddr && inputAddr === normalizeName(existing.address) && score >= THRESHOLDS.addressNameScore) {
    return { id: existing.id, verdict: 'likely', nameScore: score, distanceM, reason: 'Same address, similar name' };
  }
  return null;
}

export interface DuplicateAssessment {
  verdict: DuplicateVerdict;
  matches: CandidateMatch[];
}

/** Score all candidates; `same` wins over `likely`; best matches first. */
export function assessDuplicates(input: PlaceForMatching, candidates: (PlaceForMatching & { id: string })[]): DuplicateAssessment {
  const matches = candidates
    .filter((c) => c.id !== input.id)
    .map((c) => scoreCandidate(input, c))
    .filter((m): m is CandidateMatch => m !== null)
    .sort((a, b) => (a.verdict === b.verdict ? b.nameScore - a.nameScore || a.distanceM - b.distanceM : a.verdict === 'same' ? -1 : 1))
    .slice(0, 8);
  const verdict: DuplicateVerdict = matches.some((m) => m.verdict === 'same') ? 'same' : matches.length ? 'likely' : 'none';
  return { verdict, matches };
}

/** Likely matches the user has not explicitly dismissed. */
export function undismissedLikely(assessment: DuplicateAssessment, dismissed: readonly string[]): CandidateMatch[] {
  const set = new Set(dismissed);
  return assessment.matches.filter((m) => m.verdict === 'likely' && !set.has(m.id));
}
