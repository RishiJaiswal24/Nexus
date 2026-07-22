// Thin client for the /api/embed route. Embeddings must be generated
// server-side (the Gemini API key can't be shipped to the browser), so this
// is just a fetch wrapper — no model calls happen in this file.

export type EmbedTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export interface EmbedResponse {
  embeddings: (number[] | null)[];
  /** Present if embedding generation is unavailable (e.g. no API key configured). */
  unavailable?: boolean;
  error?: string;
}

/**
 * Requests embeddings for a batch of texts. Returns one vector per input
 * text, in order; entries can be `null` if that specific text failed to
 * embed. Never throws — on total failure it returns all-null vectors so
 * callers can fall back to keyword search instead of breaking ingestion.
 */
export async function embedTexts(
  texts: string[],
  taskType: EmbedTaskType = "RETRIEVAL_DOCUMENT"
): Promise<EmbedResponse> {
  if (texts.length === 0) {
    return { embeddings: [] };
  }

  try {
    const response = await fetch("/api/embed", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        texts,
        taskType,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        embeddings: texts.map(() => null),
        unavailable: true,
        error:
          data?.error ||
          data?.message ||
          `HTTP ${response.status}`,
      };
    }

    return data as EmbedResponse;
  } catch (err) {
    return {
      embeddings: texts.map(() => null),
      unavailable: true,
      error:
        err instanceof Error
          ? err.message
          : "Network error while contacting embedding service",
    };
  }
}

export async function embedQuery(text: string): Promise<number[] | null> {
  const { embeddings } = await embedTexts([text], "RETRIEVAL_QUERY");
  return embeddings[0] ?? null;
}
