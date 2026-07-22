import { NextRequest, NextResponse } from "next/server";
import { generateGroundedAnswer, GroundingSource } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

interface ChatRequestBody {
  query?: string;
  sources?: {
    title?: string;
    docType?: string;
    page?: string;
    snippet?: string;
  }[];
}

export async function POST(request: NextRequest) {
  let body: ChatRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const query = body.query?.trim();
  if (!query) {
    return NextResponse.json({ error: "`query` is required" }, { status: 400 });
  }
  const rawSources = Array.isArray(body.sources) ? body.sources : [];

  const sources: GroundingSource[] = rawSources.map((s, i) => ({
    index: i + 1,
    title: s.title ?? "Untitled",
    docType: s.docType ?? "Document",
    page: s.page ?? "",
    snippet: s.snippet ?? "",
  }));

  try {
    const text = await generateGroundedAnswer(query, sources);
    return NextResponse.json({ text });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Chat generation failed" },
      { status: 502 }
    );
  }
}
