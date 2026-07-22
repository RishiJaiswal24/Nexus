import { NextRequest, NextResponse } from "next/server";
import { listActivities, createActivity, CreateActivityInput } from "@/lib/server/schedule-store";
import { ActivityCategory } from "@/lib/schedule-data";

export const runtime = "nodejs";

const CATEGORIES: ActivityCategory[] = [
  "Design",
  "Procurement",
  "Construction",
  "Testing",
  "Commissioning",
];

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? undefined;
  const scheduleIdsParam = request.nextUrl.searchParams.get("scheduleIds");
  const scheduleIds = scheduleIdsParam ? scheduleIdsParam.split(",").filter(Boolean) : undefined;
  return NextResponse.json({ records: await listActivities(projectId, scheduleIds) });
}

export async function POST(request: NextRequest) {
  let body: Partial<CreateActivityInput>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.name || !body.discipline || !body.trade) {
    return NextResponse.json(
      { error: "`name`, `discipline` and `trade` are required" },
      { status: 400 }
    );
  }
  if (!body.category || !CATEGORIES.includes(body.category)) {
    return NextResponse.json(
      { error: `\`category\` must be one of: ${CATEGORIES.join(", ")}` },
      { status: 400 }
    );
  }
  if (typeof body.durationDays !== "number" || body.durationDays <= 0) {
    return NextResponse.json(
      { error: "`durationDays` must be a positive number" },
      { status: 400 }
    );
  }

  const record = await createActivity({
    projectId: body.projectId,
    scheduleId: body.scheduleId,
    name: body.name,
    discipline: body.discipline,
    category: body.category,
    durationDays: body.durationDays,
    predecessors: Array.isArray(body.predecessors) ? body.predecessors : [],
    percentComplete: typeof body.percentComplete === "number" ? body.percentComplete : 0,
    outdoor: Boolean(body.outdoor),
    trade: body.trade,
    linkedDocId: body.linkedDocId,
    notes: body.notes,
    actualStartIso: body.actualStartIso,
    actualFinishIso: body.actualFinishIso,
  });

  return NextResponse.json({ record }, { status: 201 });
}
