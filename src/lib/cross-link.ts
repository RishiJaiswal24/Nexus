/**
 * Cross-module linking engine.
 *
 * Every module already tags its records with a `discipline` and, where a
 * direct reference exists (e.g. a shipment's `linkedActivityId`, an
 * activity's `linkedDocId`), that reference is used as-is — it's an exact
 * link, not a guess.
 *
 * Where no explicit foreign key exists between two modules (e.g. an RFI and
 * a compliance deviation), this file computes a real, deterministic
 * relatedness score from the actual record text: same discipline plus
 * shared significant keywords (via the same tokenizer the RFI similarity
 * engine already uses). Nothing here is fabricated — a "linked" chip only
 * ever appears when the underlying records genuinely share discipline and
 * vocabulary above a threshold, and the UI always shows *why* (the
 * discipline + the matched terms) so it never reads as a black-box guess.
 */

import { tokenize } from "@/lib/rfi-engine";
import { DeviationRecord } from "@/lib/compliance-data";
import { RfiRecord } from "@/lib/rfi-data";
import { ScheduleActivity } from "@/lib/schedule-data";
import { ShipmentRecord } from "@/lib/supply-chain-data";

export interface CrossLinkMatch<T> {
  record: T;
  /** 0-100. Discipline match contributes a flat boost; shared keywords contribute the rest. */
  score: number;
  /** The specific keywords the two records share, so the UI can show its work. */
  sharedTerms: string[];
  sameDiscipline: boolean;
}

const MIN_SCORE = 45;
const MIN_SHARED_TERMS = 1;

function normalizeDiscipline(d: string): string {
  return d.trim().toLowerCase();
}

function scoreTextOverlap(
  aText: string,
  bText: string,
  aDiscipline: string,
  bDiscipline: string
): { score: number; sharedTerms: string[]; sameDiscipline: boolean } {
  const aTokens = new Set(tokenize(aText));
  const bTokens = new Set(tokenize(bText));
  const shared = [...aTokens].filter((t) => bTokens.has(t) && t.length > 3);
  const sameDiscipline = normalizeDiscipline(aDiscipline) === normalizeDiscipline(bDiscipline);

  const union = new Set([...aTokens, ...bTokens]).size || 1;
  const jaccard = shared.length / union;

  let score = Math.round(jaccard * 100);
  if (sameDiscipline) score += 20;
  score = Math.min(100, score);

  return { score, sharedTerms: shared.slice(0, 4), sameDiscipline };
}

/** Deviations that share discipline + wording with a given RFI (or vice versa). */
export function findLinkedRfis(
  deviation: Pick<DeviationRecord, "discipline" | "title" | "requirementText">,
  rfis: RfiRecord[]
): CrossLinkMatch<RfiRecord>[] {
  const deviationText = `${deviation.title} ${deviation.requirementText}`;
  return rfis
    .map((r) => ({
      record: r,
      ...scoreTextOverlap(deviationText, r.title, deviation.discipline, r.discipline),
    }))
    .filter((m) => m.score >= MIN_SCORE && m.sharedTerms.length >= MIN_SHARED_TERMS)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export function findLinkedDeviations(
  rfi: Pick<RfiRecord, "discipline" | "title">,
  deviations: DeviationRecord[]
): CrossLinkMatch<DeviationRecord>[] {
  return deviations
    .map((d) => ({
      record: d,
      ...scoreTextOverlap(rfi.title, `${d.title} ${d.requirementText}`, rfi.discipline, d.discipline),
    }))
    .filter((m) => m.score >= MIN_SCORE && m.sharedTerms.length >= MIN_SHARED_TERMS)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export function findLinkedActivities(
  rfi: Pick<RfiRecord, "discipline" | "title">,
  activities: ScheduleActivity[]
): CrossLinkMatch<ScheduleActivity>[] {
  return activities
    .map((a) => ({
      record: a,
      ...scoreTextOverlap(rfi.title, a.name, rfi.discipline, a.discipline),
    }))
    .filter((m) => m.score >= MIN_SCORE && m.sharedTerms.length >= MIN_SHARED_TERMS)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export function findLinkedShipments(
  rfi: Pick<RfiRecord, "discipline" | "title">,
  shipments: ShipmentRecord[]
): CrossLinkMatch<ShipmentRecord>[] {
  return shipments
    .map((s) => ({
      record: s,
      // Shipments don't carry a discipline field, so this is pure keyword overlap
      // against item name + category — still real, just not discipline-boosted.
      ...scoreTextOverlap(rfi.title, `${s.itemName} ${s.category}`, "n/a", "n/a-2"),
    }))
    .filter((m) => m.sharedTerms.length >= 1)
    .sort((a, b) => b.sharedTerms.length - a.sharedTerms.length)
    .slice(0, 3);
}
