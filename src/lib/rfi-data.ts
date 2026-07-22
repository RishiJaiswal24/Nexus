export interface SourceDoc {
  id: string;
  title: string;
  docType: string;
  page: string;
  snippet: string;
  /** Full chunk text, when available — this is what actually gets sent to the LLM for grounding; `snippet` is just the trimmed UI preview. */
  fullText?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  citedSourceIds?: string[];
  sources?: SourceDoc[];
  timestamp: string;
  pending?: boolean;
}

export interface RfiRecord {
  id: string;
  projectId?: string;
  title: string;
  discipline: string;
  status: "Open" | "Answered" | "Closed" | "Overdue";
  submittedBy: string;
  dateSubmitted: string;
  daysOpen: number;
  costImpact: "None" | "Pending review" | "Confirmed";
  scheduleImpact: "None" | "Pending review" | "Confirmed";
  resolution?: string;
  /** The actual question/body text — e.g. carried over from a compliance NCR's requirement + evidence when converted. */
  question?: string;
  project?: string;
  /** Structured references this RFI is actually about — replaces a
   * freestanding text record with links into the same entities every
   * other module uses. All optional since not every RFI touches every kind
   * of reference (e.g. a schedule-only question may have no drawing). */
  drawingDocId?: string;
  specDocId?: string;
  equipmentId?: string;
  vendorId?: string;
  area?: string;
}

export interface SimilarRfi {
  id: string;
  title: string;
  similarity: number;
  resolution: string;
  project: string;
}

// No seed sources or seed conversation — the chat starts empty and
// `sources` only ever holds passages a real grounded-answer call actually
// retrieved from the (also-empty-until-populated) knowledge base.
export const sources: SourceDoc[] = [];

export const chatThread: ChatMessage[] = [];

export const suggestedQuestions = [
  "Show me every open RFI tagged electrical",
  "Has this conflict come up on a prior project?",
  "What's the cost impact if we accept the 1/0 AWG submittal?",
];

// No seed RFIs — the log is real and persisted server-side, and starts
// empty. Kept as an exported (empty) array so the `seedIfEmpty` call sites
// elsewhere in the app keep working — seeding with an empty array is
// simply a no-op.
export const rfiLog: RfiRecord[] = [];

// No precedent library — cross-project precedent matching only ever
// compares against RFIs actually closed/answered on this project (or
// precedents a user adds for real). Combined at runtime with in-project
// closed/answered RFIs by lib/rfi-engine.ts#findSimilarRfis.
export const precedentLibrary: SimilarRfi[] = [];
