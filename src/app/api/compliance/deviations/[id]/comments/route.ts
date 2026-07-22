import { NextRequest, NextResponse } from "next/server";
import { addDeviationComment } from "@/lib/server/compliance-store";

export const runtime = "nodejs";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/compliance/deviations/[id]/comments">) {
  const { id } = await ctx.params;
  let body: { author?: string; text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.text || !body.text.trim()) {
    return NextResponse.json({ error: "`text` is required" }, { status: 400 });
  }
  const record = await addDeviationComment(id, body.author?.trim() || "Unassigned reviewer", body.text.trim());
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}
