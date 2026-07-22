import { NextRequest, NextResponse } from "next/server";
import { generateComplianceReport, ComplianceReportInput } from "@/lib/server/gemini";
import { MissingApiKeyError } from "@/lib/server/env";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: ComplianceReportInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.requirementText || !body.specTitle) {
    return NextResponse.json(
      { error: "`requirementText` and `specTitle` are required" },
      { status: 400 }
    );
  }

  try {
    const text = await generateComplianceReport(body);
    return NextResponse.json({ text });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Compliance report generation failed" },
      { status: 502 }
    );
  }
}
