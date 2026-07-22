import { NextRequest, NextResponse } from "next/server";
import { recordFloatSnapshots, getFloatHistory, FloatSnapshotInput, FloatHistoryPoint } from "@/lib/server/schedule-store";

export const runtime = "nodejs";

// The client posts the current CPM float for every activity once per load
// (throttled server-side to once/hour/activity) so the predictive layer can
// compute a real float-erosion-rate signal instead of a static one.
export async function POST(request: NextRequest) {
  let body: { snapshots?: FloatSnapshotInput[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!Array.isArray(body.snapshots)) {
    return NextResponse.json({ error: "`snapshots` must be an array" }, { status: 400 });
  }
  await recordFloatSnapshots(body.snapshots);
  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  const ids = request.nextUrl.searchParams.get("activityIds");
  const lookbackDays = Number(request.nextUrl.searchParams.get("lookbackDays") ?? 30);
  if (!ids) return NextResponse.json({ history: {} });
  const activityIds = ids.split(",").filter(Boolean);
  const history: Record<string, FloatHistoryPoint[]> = {};
  for (const id of activityIds) {
    history[id] = await getFloatHistory(id, lookbackDays);
  }
  return NextResponse.json({ history });
}
