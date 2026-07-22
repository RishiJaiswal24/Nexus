import { NextRequest, NextResponse } from "next/server";
import {
  listDeviations,
  createDeviation,
  seedIfEmpty,
  CreateDeviationInput,
} from "@/lib/server/compliance-store";
import { seedDeviations } from "@/lib/compliance-data";
import { SEED_PROJECT_ID } from "@/lib/project-data";
import { eventBus } from "@/lib/server/event-bus";
import { registerEventHandlers } from "@/lib/server/event-handlers";

export const runtime = "nodejs";

registerEventHandlers();

export async function GET(request: NextRequest) {
  await seedIfEmpty(seedDeviations);
  const projectId = request.nextUrl.searchParams.get("projectId") ?? undefined;
  return NextResponse.json({ records: await listDeviations(projectId) });
}

export async function POST(request: NextRequest) {
  await seedIfEmpty(seedDeviations);

  let body: CreateDeviationInput & { checkStatus?: string; assessmentMethod?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.checkId || !body.title || !body.discipline || !body.requirementText) {
    return NextResponse.json(
      { error: "`checkId`, `title`, `discipline` and `requirementText` are required" },
      { status: 400 }
    );
  }

  // Defense in depth: a Compliant check can never generate an NCR or a
  // manual-review assignment, regardless of what the client sends — the UI
  // already prevents this, but the server shouldn't trust that alone.
  if (body.checkStatus === "Compliant") {
    return NextResponse.json(
      { error: "Compliant checks cannot be flagged for review or NCR." },
      { status: 400 }
    );
  }
  const recordKind: CreateDeviationInput["recordKind"] =
    body.checkStatus === "Needs Review" || body.checkStatus === "Not Demonstrated" ? "Manual Review" : "NCR";

  const record = await createDeviation({
    ...body,
    recordKind,
    findingStatus: (body.checkStatus as CreateDeviationInput["findingStatus"]) ?? "Needs Review",
    assessmentMethod: (body.assessmentMethod as CreateDeviationInput["assessmentMethod"]) ?? "Deterministic",
  });

  if (recordKind === "NCR") {
    eventBus.emitTyped("compliance.ncrRaised", {
      deviationId: record.id,
      projectId: record.projectId ?? SEED_PROJECT_ID,
      discipline: record.discipline,
      checkId: record.checkId,
    });
  }

  return NextResponse.json({ record }, { status: 201 });
}
