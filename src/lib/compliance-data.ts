export type ComplianceStatus = "Compliant" | "Deviation" | "Needs Review" | "Not Demonstrated";
export type Severity = "Critical" | "Major" | "Minor" | "Info";
export type TargetKind = "Purchase Order" | "Shop Drawing" | "Vendor Submittal" | "Other";

/** Requirement schema — what kind of thing is actually being asserted. */
export type RequirementType =
  | "NUMERIC"
  | "BOOLEAN"
  | "MATERIAL"
  | "STANDARD"
  | "MANUFACTURER"
  | "REDUNDANCY"
  | "RATING"
  | "DOCUMENTATION"
  | "TEST_REQUIREMENT";

export interface CompliancePassage {
  docId: string;
  title: string;
  docType: string;
  page: string;
  snippet: string;
  fullText?: string;
  /** Leading clause/section number, e.g. "3.2.1" — undefined when the source sentence didn't start with one. */
  clauseId?: string;
}

export interface ParsedValue {
  raw: string;
  number: number;
  unit: string;
}

/** One extracted requirement, checked against the best-matching passage found in a PO / shop drawing / submittal. */
export interface ComplianceCheck {
  id: string;
  requirementText: string;
  /** Short human-readable parameter name, e.g. "Design life" or "Battery type" — derived from the atomic requirement text so results read as parameter-level findings rather than raw sentence fragments. */
  parameterLabel: string;
  requirementType: RequirementType;
  discipline: string;
  spec: CompliancePassage;
  target: (CompliancePassage & { kind: TargetKind }) | null;
  specValue: ParsedValue | null;
  targetValue: ParsedValue | null;
  status: ComplianceStatus;
  severity: Severity;
  note: string;
  /** 0-100: how confident the retrieval step is that `target` is the right passage. */
  matchConfidence: number;
  /** Short human-readable reason the match was picked (e.g. "Same equipment + parameter + unit"). */
  matchReason: string;
  /** 0-100: how confident the classify step is in the resulting status (separate from match confidence). */
  comparisonConfidence: number;
  /** How the status was decided — surfaced in the UI so a reviewer knows whether to trust a number or a model's read of prose. */
  assessmentMethod: "Deterministic" | "AI" | "Unmatched";
}

/** A single "run" of the compliance workflow: an explicit set of reference
 * documents compared against an explicit set of target documents. This is
 * the object that makes every result traceable to "Compared Against: ..."
 * instead of an implicit whole-project scan. */
export interface ComplianceRun {
  id: string;
  projectId: string;
  referenceDocIds: string[];
  referenceDocLabels: string[]; // denormalized for display, e.g. "Client Spec Rev 4"
  targetDocIds: string[];
  targetDocLabels: string[];
  runAt: string;
  runAtMs: number;
  runBy: string;
  checkCount: number;
  /** The full check results for this run, persisted so a later revision can be diffed against them without re-scanning. */
  checks: ComplianceCheck[];
  /** Set when this run was triggered as a re-check of an earlier run against updated document revisions. */
  previousRunId?: string;
  /** Change-impact summary vs. previousRunId — how many findings were resolved, newly introduced, or unchanged. */
  changeSummary?: RunChangeSummary;
}

export interface RunChangeDetail {
  requirementText: string;
  kind: "resolved" | "introduced" | "changed";
  before?: ComplianceStatus;
  after?: ComplianceStatus;
}

export interface RunChangeSummary {
  resolved: number;
  introduced: number;
  unchanged: number;
  /** Capped list of the resolved/introduced/changed items — the counts above cover the full set even if this list is truncated. */
  details: RunChangeDetail[];
}

export interface DeviationComment {
  id: string;
  author: string;
  text: string;
  at: string;
  atMs: number;
}

/** One entry in a deviation's audit trail — who did what, when. Every state
 * change (status, owner, review decision, comment) appends one of these
 * rather than overwriting history, so "who changed what and when" is
 * always reconstructable. */
export interface DeviationAuditEntry {
  at: string;
  atMs: number;
  by: string;
  action: string;
  detail?: string;
}

/** A confirmed non-conformance, persisted server-side once a reviewer flags a check. */
export interface DeviationRecord {
  id: string;
  projectId: string;
  complianceRunId?: string;
  checkId: string;
  title: string;
  discipline: string;
  status: "Open" | "Under Review" | "Resolved" | "Closed";
  severity: Severity;
  requirementText: string;
  parameterLabel: string;
  specTitle: string;
  specSnippet: string;
  /** Leading clause/section number from the spec passage, e.g. "3.2.1" — undefined when the source sentence didn't start with one. */
  specClauseId?: string;
  /** Source document ids — carried over so a converted RFI points at the same underlying documents instead of just their titles. */
  specDocId?: string;
  targetDocId?: string;
  targetTitle: string;
  targetSnippet: string;
  targetKind: TargetKind;
  dateFlagged: string;
  flaggedBy: string;
  report?: string;
  resolutionNote?: string;
  /** Distinguishes a real non-conformance (from a Deviation check) from a Needs-Review assignment. */
  recordKind: "NCR" | "Manual Review";
  /** The compliance-engine status that triggered this record (Deviation / Needs Review / Not Demonstrated) — preserved as-flagged so a later override is visibly a change, not a rewrite of history. */
  findingStatus: ComplianceStatus;
  /** How that finding was produced — lets a reviewer weigh an AI read of prose differently from a deterministic numeric comparison. */
  assessmentMethod: "Deterministic" | "AI" | "Unmatched";
  /** Engineer's disposition of the finding above. Unset until a reviewer acts on it. */
  reviewDecision?: "Accepted" | "Rejected" | "Overridden";
  /** Only set when reviewDecision is "Overridden" — the status the engineer determined is actually correct. */
  overriddenStatus?: ComplianceStatus;
  /** Required whenever reviewDecision is "Rejected" or "Overridden" — the engineering justification for disagreeing with the automated finding. */
  overrideJustification?: string;
  /** Engineer assigned to own/resolve this record — distinct from flaggedBy, who raised it. */
  owner?: string;
  /** Set once this record has been converted into an RFI, so it isn't converted twice and the link shows in the UI. */
  linkedRfiId?: string;
  comments: DeviationComment[];
  history: DeviationAuditEntry[];
}

export const severityWeight: Record<Severity, number> = {
  Critical: 22,
  Major: 10,
  Minor: 3,
  Info: 0,
};

export const severityRank: Record<Severity, number> = {
  Critical: 3,
  Major: 2,
  Minor: 1,
  Info: 0,
};

// No seed NCRs — the deviation log is real and starts empty. It only ever
// contains deviations a reviewer actually flagged from a live compliance
// scan. Kept as an exported (empty) array so the `seedIfEmpty` call sites
// elsewhere in the app keep working — seeding with an empty array is
// simply a no-op.
export const seedDeviations: DeviationRecord[] = [];
