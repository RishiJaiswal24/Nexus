import { NextRequest, NextResponse } from "next/server";
import {
  getDeviation,
  updateDeviation,
  deleteDeviation,
  UpdateDeviationInput,
} from "@/lib/server/compliance-store";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/compliance/deviations/[id]">) {
  const { id } = await ctx.params;
  const record = await getDeviation(id);
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/compliance/deviations/[id]">) {
  const { id } = await ctx.params;
  let body: UpdateDeviationInput & { actor?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { actor, ...patch } = body;
  const record = await updateDeviation(id, patch, actor);
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/compliance/deviations/[id]">) {
  const { id } = await ctx.params;
  const ok = await deleteDeviation(id);
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
