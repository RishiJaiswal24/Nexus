import { NextRequest, NextResponse } from "next/server";
import { createComplianceRun, listComplianceRuns, CreateComplianceRunInput } from "@/lib/server/compliance-store";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId");
  if (!projectId) {
    return NextResponse.json({ error: "projectId query param is required" }, { status: 400 });
  }
  return NextResponse.json({ records: await listComplianceRuns(projectId) });
}

export async function POST(request: NextRequest) {
  let body: CreateComplianceRunInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.projectId || !body.referenceDocIds?.length || !body.targetDocIds?.length) {
    return NextResponse.json(
      { error: "projectId, at least one referenceDocIds, and at least one targetDocIds are required" },
      { status: 400 }
    );
  }

  const record = await createComplianceRun({ ...body, checks: body.checks ?? [] });
  return NextResponse.json({ record }, { status: 201 });
}
