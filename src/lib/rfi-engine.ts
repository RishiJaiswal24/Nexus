import { KbDocument } from "@/lib/ingestion-data";
import { RfiRecord, SourceDoc, SimilarRfi } from "@/lib/rfi-data";

// ---------------------------------------------------------------------------
// Tokenizing / scoring helpers
// ---------------------------------------------------------------------------

const STOPWORDS = new Set([
  "the","a","an","is","are","was","were","be","been","being","to","of","in",
  "on","for","and","or","but","if","this","that","these","those","with",
  "as","at","by","from","it","its","we","you","i","do","does","did","has",
  "have","had","will","would","should","could","can","what","which","who",
  "whom","how","why","when","where","there","here","our","my","me","us",
  "please","show","tell","about","any","all","every","does the",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9/.\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

// ---------------------------------------------------------------------------
// Indexable entries — every chunk (or, for docs with no chunks, the doc
// metadata itself) becomes one retrievable unit grounded in the actual
// Module 1 knowledge base.
// ---------------------------------------------------------------------------

export interface IndexEntry {
  id: string; // `${docId}:${chunkId}`
  docId: string;
  title: string;
  docType: string;
  page: string;
  snippet: string;
  tokens: string[];
  /** Full chunk text, when this entry came from a real chunk (used for grounding the LLM, not just the trimmed preview). */
  fullText?: string;
  /** Embedding vector for fullText, if the chunk was successfully embedded during ingestion. */
  embedding?: number[];
}

// Splits long extracted text into paragraph-sized windows so retrieval can
// find the passage that's actually relevant to the question, instead of
// always returning whatever happens to be first in the document.
function splitIntoWindows(text: string, maxLen = 280): string[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const pieces = paragraphs.length > 1 ? paragraphs : text.split(/(?<=[.!?])\s+/);
  const windows: string[] = [];
  let current = "";
  for (const piece of pieces) {
    if (current && (current + " " + piece).trim().length > maxLen) {
      windows.push(current.trim());
      current = piece;
    } else {
      current = (current + " " + piece).trim();
    }
  }
  if (current) windows.push(current.trim());
  return windows.length ? windows : [text.slice(0, maxLen)];
}

export function buildIndex(documents: KbDocument[]): IndexEntry[] {
  const entries: IndexEntry[] = [];
  for (const doc of documents) {
    if (doc.chunks.length === 0) {
      const text = doc.extractedText?.trim();
      if (text) {
        const windows = splitIntoWindows(text);
        windows.forEach((snippet, i) => {
          entries.push({
            id: `${doc.id}:ext-${i}`,
            docId: doc.id,
            title: doc.name,
            docType: doc.classification,
            page:
              windows.length > 1
                ? `Extracted text, part ${i + 1} of ${windows.length}`
                : "Extracted text",
            snippet,
            tokens: tokenize(`${doc.name} ${snippet}`),
          });
        });
      } else {
        const snippet = `${doc.classification} — ${Object.entries(doc.metadata)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")}`;
        entries.push({
          id: `${doc.id}:meta`,
          docId: doc.id,
          title: doc.name,
          docType: doc.classification,
          page: `${doc.pages} pg${doc.pages === 1 ? "" : "s"}`,
          snippet,
          tokens: tokenize(`${doc.name} ${doc.classification} ${snippet}`),
        });
      }
      continue;
    }
    for (const chunk of doc.chunks) {
      entries.push({
        id: `${doc.id}:${chunk.id}`,
        docId: doc.id,
        title: doc.name,
        docType: doc.classification,
        page: chunk.heading,
        snippet: chunk.preview,
        tokens: tokenize(`${doc.name} ${chunk.heading} ${chunk.preview}`),
        fullText: chunk.text,
        embedding: chunk.embedding,
      });
    }
  }
  return entries;
}

export function scoreEntry(queryTokens: string[], entry: IndexEntry): number {
  let score = 0;
  const tokenSet = new Set(entry.tokens);
  for (const qt of queryTokens) {
    if (tokenSet.has(qt)) score += 1;
    else if (entry.tokens.some((t) => t.includes(qt) || qt.includes(t))) {
      score += 0.5;
    }
  }
  return score;
}

export interface RetrievalResult {
  entry: IndexEntry;
  score: number;
}

export function retrieve(
  query: string,
  documents: KbDocument[],
  topK = 3
): RetrievalResult[] {
  const index = buildIndex(documents);
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];
  const scored = index
    .map((entry) => ({ entry, score: scoreEntry(queryTokens, entry) }))
    // Require at least one full exact-token match (or two fuzzy partials) —
    // a single loose substring hit (e.g. query "po" fuzzy-matching inside
    // "temporary") isn't enough on its own to justify citing a passage.
    .filter((r) => r.score >= 1)
    .sort((a, b) => b.score - a.score);
  if (scored.length === 0) return [];
  const topScore = scored[0].score;
  const strong = scored.filter((r) => r.score >= Math.max(1, topScore * 0.4));
  return strong.slice(0, topK);
}

export function toSourceDocs(results: RetrievalResult[]): SourceDoc[] {
  return results.map((r) => ({
    id: r.entry.id,
    title: r.entry.title,
    docType: r.entry.docType,
    page: r.entry.page,
    snippet: r.entry.snippet,
    fullText: r.entry.fullText,
  }));
}

// ---------------------------------------------------------------------------
// Answer synthesis — deterministic, rule-based grounding over whatever the
// knowledge base actually contains right now (seed docs + anything the user
// has uploaded through Module 1).
// ---------------------------------------------------------------------------

function trimSentence(s: string, maxLen = 240): string {
  let out = s.replace(/\.\.\.$/, "").replace(/\s+/g, " ").trim();
  if (out.length > maxLen) {
    const cut = out.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(" ");
    out = (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + "\u2026";
  }
  return out;
}

export function synthesizeAnswer(
  query: string,
  results: RetrievalResult[]
): { text: string; citedSourceIds: string[] } {
  if (results.length === 0) {
    return {
      text:
        "I couldn't find anything in the indexed knowledge base that speaks directly to that. Try rephrasing, or upload the relevant document through Module 1 — Ingestion so it's searchable here.",
      citedSourceIds: [],
    };
  }

  const q = query.toLowerCase();
  const citedSourceIds = results.map((r) => r.entry.id);
  const clauses = results.map((r, i) => {
    const text = trimSentence(r.entry.snippet).replace(/[.\u2026]+$/, "");
    return `${text}[${i + 1}].`;
  });

  let lead: string;
  if (/cost|price|\$|budget|impact/.test(q)) {
    lead = "Here's what the indexed documents show on cost:";
  } else if (/similar|prior|before|precedent|past/.test(q)) {
    lead = "Pulling from related project history:";
  } else if (/schedule|delay|lead time|late/.test(q)) {
    lead = "On timing:";
  } else if (/meet|minutes|action item/.test(q)) {
    lead = "From the project record:";
  } else {
    lead = "Based on the indexed project documents:";
  }

  const body = clauses.length === 1 ? clauses[0] : clauses.join(" ");
  const text = `${lead} ${body}`;

  return { text, citedSourceIds };
}

// ---------------------------------------------------------------------------
// Similar-RFI detection — works for any record, not just a hardcoded one.
// ---------------------------------------------------------------------------

function rfiTokens(r: { title: string; discipline: string }): string[] {
  return tokenize(`${r.title} ${r.discipline}`);
}

export function findSimilarRfis(
  record: RfiRecord,
  candidates: RfiRecord[],
  precedents: SimilarRfi[] = []
): SimilarRfi[] {
  const recordTokens = new Set(rfiTokens(record));

  const fromLog: SimilarRfi[] = candidates
    .filter((c) => c.id !== record.id && (c.status === "Closed" || c.status === "Answered"))
    .map((c) => {
      const cTokens = new Set(rfiTokens(c));
      let overlap = 0;
      for (const t of recordTokens) if (cTokens.has(t)) overlap += 1;
      const union = new Set([...recordTokens, ...cTokens]).size || 1;
      const similarity = Math.round((overlap / union) * 100 * 2); // scaled, capped below
      return {
        id: c.id,
        title: c.title,
        similarity: Math.min(97, similarity),
        resolution: c.resolution ?? "Resolved — see RFI log for detail.",
        project: c.project ?? "This project",
      };
    })
    .filter((s) => s.similarity >= 25);

  const combined = [...fromLog, ...precedents.filter((p) => p.id !== record.id)];
  combined.sort((a, b) => b.similarity - a.similarity);
  return combined.slice(0, 3);
}

// ---------------------------------------------------------------------------
// Drafting
// ---------------------------------------------------------------------------

export function draftResponseFromPrecedent(
  record: RfiRecord,
  similar: SimilarRfi[]
): string {
  if (similar.length === 0) {
    return `Draft response — ${record.id}\n\nNo close precedent was found in the project record. Recommend routing to the ${record.discipline} engineer of record for a first-principles response.`;
  }
  const top = similar[0];
  return [
    `Draft response — ${record.id}: ${record.title}`,
    "",
    `Precedent: ${top.id} (${top.project}, ${top.similarity}% match)`,
    `Prior resolution: ${top.resolution}`,
    "",
    `Recommended response: Consistent with ${top.id}, this submittal should be held to the governing specification with no deviation granted absent a documented engineering change. Recommend the design team confirm applicability and issue a written response referencing ${top.id} as precedent.`,
  ].join("\n");
}

let draftCounter = 300;
export function nextRfiId(existing: RfiRecord[]): string {
  const nums = existing
    .map((r) => parseInt(r.id.replace(/\D/g, ""), 10))
    .filter((n) => !Number.isNaN(n));
  const max = nums.length ? Math.max(...nums, draftCounter) : draftCounter;
  draftCounter = max + 1;
  return `RFI-${String(draftCounter).padStart(4, "0")}`;
}

function inferDiscipline(text: string): string {
  const t = text.toLowerCase();
  if (/electric|switchgear|ground|conduit|panel/.test(t)) return "Electrical";
  if (/mechanical|chiller|crac|hvac|duct/.test(t)) return "Mechanical";
  if (/structural|floor|load|slab|beam/.test(t)) return "Structural";
  if (/fire|suppression|sprinkler/.test(t)) return "Fire Protection";
  return "General";
}

export function draftRfiFromSource(
  source: SourceDoc,
  context: string,
  existing: RfiRecord[]
): RfiRecord {
  const id = nextRfiId(existing);
  const title = `Clarification requested re: ${source.title.replace(/\.(pdf|docx|xlsx|jpg)$/i, "")}`;
  return {
    id,
    title: title.length > 90 ? title.slice(0, 87) + "..." : title,
    discipline: inferDiscipline(`${source.title} ${source.docType} ${context}`),
    status: "Open",
    submittedBy: "Draft — not yet submitted",
    dateSubmitted: new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    daysOpen: 0,
    costImpact: "Pending review",
    scheduleImpact: "Pending review",
  };
}
