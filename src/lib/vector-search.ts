import { KbDocument } from "@/lib/ingestion-data";
import { embedQuery } from "@/lib/ingestion/embed-client";
import {
  buildIndex,
  tokenize,
  scoreEntry,
  IndexEntry,
  RetrievalResult,
} from "@/lib/rfi-engine";

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// gemini-embedding-001 vectors are normalized, so cosine similarity for a
// genuinely relevant passage typically lands well above this; below it the
// match is usually noise.
const VECTOR_SIMILARITY_THRESHOLD = 0.45;

export interface HybridRetrievalMeta {
  usedVectorSearch: boolean;
  embeddingError?: string;
}

/**
 * Real vector similarity search: embeds the query (via the backend, since
 * the API key is server-only), then ranks every indexed chunk that has a
 * stored embedding by cosine similarity. Chunks that don't have an
 * embedding yet (e.g. seed/demo docs, or docs ingested before an API key
 * was configured) are still searchable via keyword matching, and both
 * result sets are merged — vector matches ranked first since they're
 * semantic rather than literal.
 */
export async function retrieveHybrid(
  query: string,
  documents: KbDocument[],
  topK = 3
): Promise<{ results: RetrievalResult[]; meta: HybridRetrievalMeta }> {
  const index = buildIndex(documents);
  const queryTokens = tokenize(query);

  const withEmbedding = index.filter((e): e is IndexEntry & { embedding: number[] } => !!e.embedding);
  const withoutEmbedding = index.filter((e) => !e.embedding);

  let vectorResults: RetrievalResult[] = [];
  let embeddingError: string | undefined;

  if (withEmbedding.length > 0) {
    const queryVec = await embedQuery(query).catch((err) => {
      embeddingError = err instanceof Error ? err.message : "Query embedding failed";
      return null;
    });
    if (queryVec) {
      vectorResults = withEmbedding
        .map((entry) => ({ entry, score: cosineSimilarity(queryVec, entry.embedding) }))
        .filter((r) => r.score >= VECTOR_SIMILARITY_THRESHOLD)
        .sort((a, b) => b.score - a.score);
    } else if (!embeddingError) {
      embeddingError = "Embedding service unavailable";
    }
  }

  // Keyword fallback — always computed for chunks with no embedding, and
  // also used as the sole path if query embedding failed outright.
  const keywordPool = vectorResults.length > 0 ? withoutEmbedding : index;
  let keywordResults: RetrievalResult[] = [];
  if (queryTokens.length > 0) {
    keywordResults = keywordPool
      .map((entry) => ({ entry, score: scoreEntry(queryTokens, entry) }))
      .filter((r) => r.score >= 1)
      .sort((a, b) => b.score - a.score);
  }

  const seen = new Set<string>();
  const merged: RetrievalResult[] = [];
  for (const r of [...vectorResults, ...keywordResults]) {
    if (seen.has(r.entry.id)) continue;
    seen.add(r.entry.id);
    merged.push(r);
    if (merged.length >= topK) break;
  }

  return {
    results: merged,
    meta: { usedVectorSearch: vectorResults.length > 0, embeddingError },
  };
}
