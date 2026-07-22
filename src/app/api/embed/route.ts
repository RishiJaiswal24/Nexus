import { NextRequest, NextResponse } from "next/server";
import { embedTexts, EmbedTaskType } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

interface EmbedRequestBody {
  texts?: string[];
  taskType?: EmbedTaskType;
}

const MAX_TEXTS_PER_REQUEST = 200;

export async function POST(request: NextRequest) {
  let body: EmbedRequestBody;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const texts = body.texts;

  if (!Array.isArray(texts) || texts.some((t) => typeof t !== "string")) {
    return NextResponse.json(
      { error: "`texts` must be an array of strings" },
      { status: 400 }
    );
  }

  if (texts.length === 0) {
    return NextResponse.json({ embeddings: [] });
  }

  if (texts.length > MAX_TEXTS_PER_REQUEST) {
    return NextResponse.json(
      {
        error: `Too many texts in one request (max ${MAX_TEXTS_PER_REQUEST})`,
      },
      { status: 400 }
    );
  }

  const taskType: EmbedTaskType =
    body.taskType === "RETRIEVAL_QUERY"
      ? "RETRIEVAL_QUERY"
      : "RETRIEVAL_DOCUMENT";

  try {
    const embeddings = await embedTexts(texts, taskType);

    return NextResponse.json({
      embeddings,
    });
  } catch (err) {
    console.error("Gemini Embedding Error:", err);

    // Missing API key
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json(
        {
          error: "GEMINI_API_KEY is not configured",
          code: "MISSING_API_KEY",
        },
        {
          status: 500,
        }
      );
    }

    const message =
      err instanceof Error ? err.message : "Unknown embedding error";

    const lower = message.toLowerCase();

    // Invalid API Key
    if (
      lower.includes("401") ||
      lower.includes("unauthorized") ||
      lower.includes("invalid api key") ||
      lower.includes("api key not valid")
    ) {
      return NextResponse.json(
        {
          error: "Invalid Gemini API Key",
          code: "INVALID_API_KEY",
        },
        {
          status: 401,
        }
      );
    }

    // Rate Limit / Quota
    if (
      lower.includes("429") ||
      lower.includes("quota") ||
      lower.includes("rate limit") ||
      lower.includes("resource_exhausted")
    ) {
      return NextResponse.json(
        {
          error: "Gemini Rate Limit Reached",
          code: "RATE_LIMIT",
        },
        {
          status: 429,
        }
      );
    }

    // Network errors
    if (
      lower.includes("fetch") ||
      lower.includes("network") ||
      lower.includes("failed to fetch") ||
      lower.includes("timeout") ||
      lower.includes("econnreset") ||
      lower.includes("socket")
    ) {
      return NextResponse.json(
        {
          error: "Unable to reach Gemini",
          code: "NETWORK_ERROR",
        },
        {
          status: 503,
        }
      );
    }

    // Gemini internal errors
    if (
      lower.includes("500") ||
      lower.includes("503") ||
      lower.includes("internal") ||
      lower.includes("server error")
    ) {
      return NextResponse.json(
        {
          error: "Gemini service temporarily unavailable",
          code: "SERVER_ERROR",
        },
        {
          status: 503,
        }
      );
    }

    // Unknown error
    return NextResponse.json(
      {
        error: message,
        code: "UNKNOWN_ERROR",
      },
      {
        status: 500,
      }
    );
  }
}