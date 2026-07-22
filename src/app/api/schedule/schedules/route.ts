import { NextRequest, NextResponse } from "next/server";
import { listSchedules, createSchedule } from "@/lib/server/schedule-store";
import type { ScheduleSource } from "@/lib/schedule-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId");
  if (!projectId) {
    return NextResponse.json({ error: "projectId query param is required" }, { status: 400 });
  }
  return NextResponse.json({ records: await listSchedules(projectId) });
}

export async function POST(request: NextRequest) {
  let body: { projectId?: string; name?: string; source?: ScheduleSource };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.projectId || !body.name) {
    return NextResponse.json({ error: "projectId and name are required" }, { status: 400 });
  }
  const record = await createSchedule({ projectId: body.projectId, name: body.name, source: body.source });
  return NextResponse.json({ record }, { status: 201 });
}
