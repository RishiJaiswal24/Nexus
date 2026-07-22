import { NextRequest, NextResponse } from "next/server";
import { getTest, updateTest } from "@/lib/server/commissioning-store";
import { applyStatusTransition } from "@/lib/commissioning-engine";
import { CommissioningTestStatus } from "@/lib/commissioning-data";
import { SEED_PROJECT_ID } from "@/lib/project-data";

export const runtime = "nodejs";

const VALID_STATUSES: CommissioningTestStatus[] = ["Pending", "Pass", "Fail", "Retest"];

export async function PATCH(request: NextRequest, context: RouteContext<"/api/commissioning/tests/[id]">) {
  const { id } = await context.params;
  const projectId = request.nextUrl.searchParams.get("projectId") ?? SEED_PROJECT_ID;
  const existing = await getTest(id, projectId);
  if (!existing) {
    return NextResponse.json({ error: "Test item not found" }, { status: 404 });
  }

  let body: { status?: CommissioningTestStatus; testedBy?: string; notes?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.status && !VALID_STATUSES.includes(body.status)) {
    return NextResponse.json(
      { error: `\`status\` must be one of: ${VALID_STATUSES.join(", ")}` },
      { status: 400 }
    );
  }
  if (body.status === "Retest" && existing.status !== "Fail" && existing.status !== "Retest") {
    return NextResponse.json(
      { error: "Only an item currently marked Fail can be moved to Retest." },
      { status: 400 }
    );
  }

  const next = body.status
    ? applyStatusTransition(existing, body.status, { testedBy: body.testedBy, notes: body.notes })
    : { ...existing, testedBy: body.testedBy ?? existing.testedBy, notes: body.notes ?? existing.notes };

  const record = await updateTest(
    id,
    {
      status: next.status,
      retestCount: next.retestCount,
      testedBy: next.testedBy,
      testedDateIso: next.testedDateIso,
      notes: next.notes,
    },
    projectId
  );

  return NextResponse.json({ record });
}
