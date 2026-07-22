import { NextRequest, NextResponse } from "next/server";
import { extractStructuredItems, StructuredChunkInput } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

interface RequestBody {
  chunks: StructuredChunkInput[];
  mode: "requirement" | "evidence";
}

export async function POST(request: NextRequest) {
  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!Array.isArray(body.chunks)) {
    return NextResponse.json({ error: "`chunks` must be an array" }, { status: 400 });
  }
  if (body.mode !== "requirement" && body.mode !== "evidence") {
    return NextResponse.json({ error: "`mode` must be 'requirement' or 'evidence'" }, { status: 400 });
  }

  try {
    const items = await extractStructuredItems(body.chunks, body.mode);
    return NextResponse.json({ items });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[extract-structured]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Structured extraction failed" },
      { status: 502 }
    );
  }
}
