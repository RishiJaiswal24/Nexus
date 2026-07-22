import { NextRequest, NextResponse } from "next/server";
import { listResources, createResource, CreateResourceInput } from "@/lib/server/schedule-store";

export const runtime = "nodejs";

const SHIFTS = ["Day", "Swing", "Night"];

export async function GET() {
  return NextResponse.json({ records: await listResources() });
}

export async function POST(request: NextRequest) {
  let body: Partial<CreateResourceInput>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.trade) {
    return NextResponse.json({ error: "`trade` is required" }, { status: 400 });
  }
  if (typeof body.availableCrews !== "number" || body.availableCrews < 0) {
    return NextResponse.json({ error: "`availableCrews` must be a non-negative number" }, { status: 400 });
  }
  if (!body.shift || !SHIFTS.includes(body.shift)) {
    return NextResponse.json({ error: `\`shift\` must be one of: ${SHIFTS.join(", ")}` }, { status: 400 });
  }
  if (!body.availabilityDateIso) {
    return NextResponse.json({ error: "`availabilityDateIso` is required" }, { status: 400 });
  }

  const record = await createResource({
    trade: body.trade,
    availableCrews: body.availableCrews,
    shift: body.shift,
    availabilityDateIso: body.availabilityDateIso,
    currentAllocation: typeof body.currentAllocation === "number" ? body.currentAllocation : 0,
  });

  return NextResponse.json({ record }, { status: 201 });
}
