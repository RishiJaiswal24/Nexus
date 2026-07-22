export type DocType = "PDF" | "Excel" | "Word" | "Image";

export type PipelineStage =
  | "uploaded"
  | "ocr"
  | "classified"
  | "chunked"
  | "embedded"
  | "indexed";

export const pipelineStages: { key: PipelineStage; label: string }[] = [
  { key: "uploaded", label: "Uploaded" },
  { key: "ocr", label: "OCR / extract" },
  { key: "classified", label: "Classified" },
  { key: "chunked", label: "Chunked" },
  { key: "embedded", label: "Embedded" },
  { key: "indexed", label: "Indexed" },
];


export interface Chunk {
    id: string;
    heading: string;
    preview: string;
    text: string;
    tokens: number;
    characterCount: number;
    pageStart?: number;
    pageEnd?: number;
    embedding?: number[];
}

export interface KbDocument {
  fileHash?: string;
  id: string;
  projectId: string;
  name: string;
  type: DocType;
  classification: string;
  confidence: number;
  sizeLabel: string;
  sizeBytes: number;
  pages: number;
  chunkCount: number;
  uploadedAt: string;
  uploadedAtMs: number;
  uploadedBy: string;
  metadata: Record<string, string>;
  chunks: Chunk[];
  extractedText?: string;
  hasOriginal?: boolean;
  warning?: string;
  /** Points at the older document this one replaces (e.g. Rev C's record points at Rev B's id). Set explicitly by a user — revision numbering alone isn't reliable enough to infer this automatically. Forms a chain; the doc nothing else points at is the latest revision. */
  supersedesDocId?: string;
}

// The full document-type taxonomy from the platform redesign. The
// classifier suggests one of these on upload; the user confirms or
// overrides it before the document lands in the repository — see
// components/ingestion/dropzone.tsx.
export const documentTypeOptions = [
  "Specification",
  "Drawing",
  "Shop Drawing",
  "Vendor Submittal",
  "Vendor Datasheet",
  "Purchase Order",
  "Inspection Report",
  "Method Statement",
  "Commissioning Procedure",
  "Material Approval",
  "Quality Checklist",
  "RFI",
  "Contract",
  "Schedule",
  "BoQ",
  "Meeting Minutes",
  "Change Order",
  "Calculation",
  "Field Photo",
] as const;

// Structured metadata every uploaded document should be taggable with, per
// the redesign brief — stored as plain keys in KbDocument.metadata rather
// than a schema change, so the same generic display/edit UI keeps working.
export const structuredMetadataFields = [
  "Revision",
  "Vendor",
  "Discipline",
  "Package",
  "Area",
  "Equipment",
  "Subsystem",
  "Status",
  "Approval Stage",
] as const;

// Standard construction-document approval-stage vocabulary — offered as
// suggestions wherever "Approval Stage" is edited, so revision status stays
// comparable across documents instead of drifting into free-text variants.
export const approvalStageOptions = ["IFR", "IFA", "IFC", "As-Built"] as const;

// No seed / demo documents — this is a real knowledge base. It starts
// empty and only ever contains what a user actually drops into the
// uploader (genuinely parsed, chunked, embedded, and stored, blob
// included). Kept as an exported array (rather than deleted outright) so
// the `seedIfEmpty` call sites elsewhere in the app keep working — seeding
// with an empty array is simply a no-op.
export const seedKbDocuments: KbDocument[] = [];
