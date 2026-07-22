import { NextRequest, NextResponse } from "next/server";
import {
  listRisks,
  createRisk,
  seedIfEmpty,
  findActiveRiskForActivity,
  CreateRiskInput,
} from "@/lib/server/schedule-store";
import { seedRiskLog } from "@/lib/schedule-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  await seedIfEmpty(seedRiskLog);
  const projectId = request.nextUrl.searchParams.get("projectId") ?? undefined;
  return NextResponse.json({ records: await listRisks(projectId) });
}

export async function POST(request: NextRequest) {
  await seedIfEmpty(seedRiskLog);

  let body: CreateRiskInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.activityId || !body.activityName || !body.discipline) {
    return NextResponse.json(
      { error: "`activityId`, `activityName` and `discipline` are required" },
      { status: 400 }
    );
  }

  // Idempotency guard: an activity that already has an Open/Mitigating risk
  // log entry doesn't get a second one. The client disables the "Escalate"
  // button once flagged, but this makes it true regardless of client state
  // (second tab, retried request, etc.) — return the existing record instead
  // of creating a duplicate.
  const existing = await findActiveRiskForActivity(body.activityId);
  if (existing) {
    return NextResponse.json({ record: existing, duplicate: true }, { status: 200 });
  }

  const record = await createRisk(body);
  return NextResponse.json({ record }, { status: 201 });
}
