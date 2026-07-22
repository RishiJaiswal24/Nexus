import { NextRequest, NextResponse } from "next/server";
import { listRfis, createRfi, seedIfEmpty } from "@/lib/server/rfi-store";
import { rfiLog as seedRfiLog } from "@/lib/rfi-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? undefined;
  await seedIfEmpty(seedRfiLog, projectId);
  return NextResponse.json({ records: await listRfis(projectId) });
}

interface CreateRfiBody {
  projectId?: string;
  title?: string;
  discipline?: string;
  status?: string;
  submittedBy?: string;
  costImpact?: string;
  scheduleImpact?: string;
  drawingDocId?: string;
  specDocId?: string;
  equipmentId?: string;
  vendorId?: string;
  area?: string;
  question?: string;
}

export async function POST(request: NextRequest) {
  await seedIfEmpty(seedRfiLog);

  let body: CreateRfiBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.title || !body.discipline) {
    return NextResponse.json(
      { error: "`title` and `discipline` are required" },
      { status: 400 }
    );
  }

  const record = await createRfi({
    projectId: body.projectId,
    title: body.title,
    discipline: body.discipline,
    status: (body.status as "Open" | "Answered" | "Closed" | "Overdue") ?? "Open",
    submittedBy: body.submittedBy,
    costImpact: body.costImpact as "None" | "Pending review" | "Confirmed" | undefined,
    scheduleImpact: body.scheduleImpact as "None" | "Pending review" | "Confirmed" | undefined,
    drawingDocId: body.drawingDocId,
    specDocId: body.specDocId,
    equipmentId: body.equipmentId,
    vendorId: body.vendorId,
    area: body.area,
    question: body.question,
  });

  return NextResponse.json({ record }, { status: 201 });
}
