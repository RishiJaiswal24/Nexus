import { NextRequest, NextResponse } from "next/server";
import { generateMitigationPlan, MitigationPlanInput } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: MitigationPlanInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.activityId || !body.activityName) {
    return NextResponse.json(
      { error: "`activityId` and `activityName` are required" },
      { status: 400 }
    );
  }

  try {
    const text = await generateMitigationPlan(body);
    return NextResponse.json({ text });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Mitigation plan generation failed" },
      { status: 502 }
    );
  }
}
