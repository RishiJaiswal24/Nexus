import {putDocument,putBlob,findDuplicateDocument,} from "./db";
import { DocType, KbDocument, PipelineStage, structuredMetadataFields } from "@/lib/ingestion-data";
import { extractText } from "./extract";
import { classifyDocument, extractMetadata } from "./classify";
import { chunkText } from "./chunk";

import { formatBytes } from "./format";
import { embedTexts } from "./embed-client";
import { getAllDocuments } from "./db";

const PDF_EXTS = ["pdf"];
const EXCEL_EXTS = ["xlsx", "xls", "csv"];
// .docx only: extraction goes through Mammoth, which reads the OOXML docx
// format and cannot parse the legacy binary .doc format. Claiming .doc
// support and silently mis-extracting it is worse than rejecting it.
const WORD_EXTS = ["docx"];
const IMAGE_EXTS = ["png", "jpg", "jpeg", "heic", "webp", "gif"];

export interface TypeCheckResult {
  type: DocType | null;
  /** Present when the file is rejected outright (unsupported / legacy format). */
  rejectionReason?: string;
}

/**
 * Classifies a filename into one of the four formats this pipeline can
 * actually process. Anything else — including the legacy .doc format — is
 * rejected with an explicit reason instead of silently falling through to
 * PDF extraction (which would produce garbage text).
 */
export function classifyFileType(filename: string): TypeCheckResult {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (PDF_EXTS.includes(ext)) return { type: "PDF" };
  if (EXCEL_EXTS.includes(ext)) return { type: "Excel" };
  if (WORD_EXTS.includes(ext)) return { type: "Word" };
  if (IMAGE_EXTS.includes(ext)) return { type: "Image" };
  if (ext === "doc") {
    return {
      type: null,
      rejectionReason:
        "Legacy .doc files aren't supported — only .docx (the extractor reads OOXML, not the old binary format). Please re-save as .docx and re-upload.",
    };
  }
  return {
    type: null,
    rejectionReason: `".${ext || "unknown"}" isn't a supported format. Upload PDF, Excel (.xlsx/.xls/.csv), Word (.docx), or an image (.png/.jpg/.heic/.webp/.gif).`,
  };
}

/** @deprecated kept for callers that only need a best-effort label; prefer classifyFileType, which can reject. */
export function inferType(filename: string): DocType {
  return classifyFileType(filename).type ?? "PDF";
}

// Cap what we persist per document so a handful of large PDFs can't blow
// past MongoDB's 16MB document size limit (extractedText) or grow GridFS
// storage unbounded in a demo environment (blob).
const MAX_STORED_TEXT_CHARS = 200_000;
const MAX_STORED_BLOB_BYTES = 25 * 1024 * 1024;
async function generateFileHash(file: File): Promise<string> {

    const buffer = await file.arrayBuffer();

    const hashBuffer = await crypto.subtle.digest(
        "SHA-256",
        buffer
    );

    const hashArray = Array.from(
        new Uint8Array(hashBuffer)
    );

    return hashArray
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");

}
export async function runIngestionPipeline(
  file: File,
  projectId: string,
  onStage: (stage: PipelineStage) => void
): Promise<KbDocument> {
  onStage("uploaded");
  const { type, rejectionReason } = classifyFileType(file.name);
  const fileHash = await generateFileHash(file);

const duplicate = await findDuplicateDocument(fileHash);

// Note: a duplicate found here keeps its original projectId even if this
// upload happened inside a different project. Cross-project document
// sharing/linking is future scope (see redesign doc); today the KB is a
// single shared MongoDB collection filtered by projectId in the UI.
if (duplicate) {

    duplicate.uploadedAt = "Already uploaded";

    return duplicate;

}
  if (!type) {
    throw new Error(rejectionReason ?? "Unsupported file format.");
  }
  const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  onStage("ocr"); // "OCR / extract" — real text extraction happens here
  let extraction;
  try {
    extraction = await extractText(file, type);
  } catch (err) {
    extraction = {
      text: "",
      pages: 1,
      extra: {},
      warning: err instanceof Error ? err.message : "Extraction failed",
    };
  }

  onStage("classified");
  const { classification, confidence } = classifyDocument(
    extraction.text,
    file.name,
    type
  );
  const metadata = {
    ...extractMetadata(extraction.text, file.name, type, classification),
    ...extraction.extra,
  };

  onStage("chunked");
  const chunks = chunkText(extraction.text, id);

  onStage("embedded");
  // Real embeddings: batch-embed every chunk's full text through the
  // /api/embed route (Gemini gemini-embedding-001, server-side — the API
  // key never reaches the browser). If embedding is unavailable (no
  // GEMINI_API_KEY configured, network error, etc.) chunks are still stored
  // in full; they just won't have a vector, and retrieval falls back to
  // keyword search for them.
  let embedWarning: string |undefined;

if (chunks.length > 0) {

    const {
        embeddings,
        unavailable,
        error
    } = await embedTexts(
        chunks.map(c => c.text),
        "RETRIEVAL_DOCUMENT"
    );

    embeddings.forEach((vec, i) => {
        if (vec) {
            chunks[i].embedding = vec;
        }
    });

    if (unavailable) {

        const err = (error || "").toLowerCase();

        if (
            err.includes("api key") ||
            err.includes("gemini_api_key") ||
            err.includes("missing")
        ) {

            embedWarning =
                "Gemini API key is not configured. Semantic search is disabled and keyword search will be used.";

        }

        else if (
            err.includes("401") ||
            err.includes("unauthorized") ||
            err.includes("invalid api key")
        ) {

            embedWarning =
                "Invalid Gemini API key. Please verify your API credentials.";

        }

        else if (
            err.includes("429") ||
            err.includes("quota") ||
            err.includes("rate limit")
        ) {

            embedWarning =
                "Gemini rate limit reached. Document has been indexed using keyword search only.";

        }

        else if (
            err.includes("fetch") ||
            err.includes("network") ||
            err.includes("failed to fetch") ||
            err.includes("timeout")
        ) {

            embedWarning =
                "Unable to reach Gemini embedding service. Check your internet connection.";

        }

        else if (
            err.includes("500") ||
            err.includes("503") ||
            err.includes("internal")
        ) {

            embedWarning =
                "Gemini embedding service is temporarily unavailable.";

        }

        else {

            embedWarning =
                `Embedding failed: ${error}. Keyword search is still available.`;

        }
    }
}

  const now = Date.now();
  const seededMetadata = { ...metadata };
  for (const field of structuredMetadataFields) {
    if (!(field in seededMetadata)) seededMetadata[field] = "";
  }
  if (!seededMetadata["Status"]) seededMetadata["Status"] = "Under Review";
  if (!seededMetadata["Approval Stage"]) seededMetadata["Approval Stage"] = "Draft";

  const doc: KbDocument = {
    id,
    projectId,
    name: file.name,
    type,
    classification,
    confidence,
    sizeLabel: formatBytes(file.size),
    sizeBytes: file.size,
    pages: extraction.pages,
    chunkCount: chunks.length,
    uploadedAt: "Just now",
    uploadedAtMs: now,
    uploadedBy: "You",
    metadata: seededMetadata,
    // Every chunk produced by chunkText() is kept — no artificial cap. Large
    // documents can run to hundreds of chunks; no artificial limit is
    // applied here (unlike the extracted-text / blob caps below, which
    // exist for genuinely large raw payloads and MongoDB's document size
    // limit).
    chunks,
    extractedText: extraction.text.slice(0, MAX_STORED_TEXT_CHARS),
    hasOriginal: file.size <= MAX_STORED_BLOB_BYTES,
    warning: [extraction.warning, embedWarning].filter(Boolean).join(" "),
  };
  if (!doc.warning) delete doc.warning;

  onStage("indexed");
  await putDocument({
  ...doc,
  fileHash,
} as any);
  if (doc.hasOriginal) {
    await putBlob(id, file);
  }

  return doc;
}
