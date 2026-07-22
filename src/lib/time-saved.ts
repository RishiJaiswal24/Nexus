/**
 * "Time saved" framing helpers.
 *
 * These are estimates, not measurements — there's no ground truth for how
 * long a human reviewer would have taken on this exact document set. To
 * keep the framing honest:
 *   - The "AI time" side is always a real, measured number (wall-clock
 *     duration of the actual scan/answer that ran).
 *   - The "manual time" side is a stated, disclosed heuristic (minutes per
 *     requirement / per page / per RFI), not an invented headline figure.
 * The UI always labels this as an estimate.
 */

// Disclosed heuristics — deliberately conservative, sourced from typical
// manual QA/spec-review cadence (a reviewer reading one requirement against
// a submittal, or one page of a spec/PO against its counterpart).
export const MINUTES_PER_REQUIREMENT_MANUAL = 3.5;
export const MINUTES_PER_PAGE_MANUAL = 2.5;
export const MINUTES_PER_RFI_LOOKUP_MANUAL = 20;

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.max(1, Math.round(ms))}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = seconds / 60;
  return `${minutes.toFixed(1)} min`;
}

export function formatHours(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = minutes / 60;
  return `${hours.toFixed(1)} hr${hours >= 1.95 ? "s" : ""}`;
}

/** Compliance scan: X requirements across Y documents, checked in `elapsedMs`. */
export function complianceScanSaving(
  requirementCount: number,
  pageCount: number,
  elapsedMs: number
) {
  const manualMinutes =
    requirementCount * MINUTES_PER_REQUIREMENT_MANUAL + pageCount * MINUTES_PER_PAGE_MANUAL;
  return {
    aiLabel: formatDuration(elapsedMs),
    manualLabel: formatHours(manualMinutes),
    manualMinutes,
  };
}

/** A single flagged requirement / NCR report: one requirement, one spec passage. */
export function singleCheckSaving(elapsedMs: number) {
  const manualMinutes = MINUTES_PER_REQUIREMENT_MANUAL + MINUTES_PER_PAGE_MANUAL;
  return {
    aiLabel: formatDuration(elapsedMs),
    manualLabel: formatHours(manualMinutes),
    manualMinutes,
  };
}

/** Document ingestion: N documents / P pages classified, chunked, and embedded automatically. */
export function ingestionSaving(documentCount: number, totalPages: number) {
  // Manual equivalent: someone reading + manually tagging/filing each page.
  const manualMinutes = totalPages * MINUTES_PER_PAGE_MANUAL + documentCount * 1.5;
  return { manualLabel: formatHours(manualMinutes), manualMinutes };
}
/** RFI precedent lookup: searching every past RFI + KB doc by hand. */
export function rfiLookupSaving(rfiCount: number, elapsedMs: number) {
  const manualMinutes = Math.max(rfiCount, 1) * MINUTES_PER_RFI_LOOKUP_MANUAL;
  return {
    aiLabel: formatDuration(elapsedMs),
    manualLabel: formatHours(manualMinutes),
    manualMinutes,
  };
}
