import { NextRequest, NextResponse } from "next/server";
import { classifyQualitativeRequirements, QualitativeClassifyItem } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

interface RequestBody {
  items: QualitativeClassifyItem[];
}

export async function POST(request: NextRequest) {
  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!Array.isArray(body.items)) {
    return NextResponse.json({ error: "`items` must be an array" }, { status: 400 });
  }

  try {
    const results = await classifyQualitativeRequirements(body.items);
    return NextResponse.json({ results });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[classify-qualitative] Gemini call failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Qualitative classification failed" },
      { status: 502 }
    );
  }
}
