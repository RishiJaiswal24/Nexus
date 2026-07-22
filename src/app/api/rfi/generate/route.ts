import { NextRequest, NextResponse } from "next/server";
import { generateRfiDraft, RfiDraftInput } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: RfiDraftInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.mode !== "response" && body.mode !== "new") {
    return NextResponse.json(
      { error: "`mode` must be 'response' or 'new'" },
      { status: 400 }
    );
  }

  try {
    const draftText = await generateRfiDraft(body);
    return NextResponse.json({ text: draftText });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "RFI drafting failed" },
      { status: 502 }
    );
  }
}
