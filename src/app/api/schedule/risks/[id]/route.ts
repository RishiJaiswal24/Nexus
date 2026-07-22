import { NextRequest, NextResponse } from "next/server";
import {
  getRisk,
  updateRisk,
  deleteRisk,
  UpdateRiskInput,
} from "@/lib/server/schedule-store";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/schedule/risks/[id]">) {
  const { id } = await ctx.params;
  const record = await getRisk(id);
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/schedule/risks/[id]">) {
  const { id } = await ctx.params;
  let patch: UpdateRiskInput;
  try {
    patch = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const record = await updateRisk(id, patch);
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/schedule/risks/[id]">) {
  const { id } = await ctx.params;
  const ok = await deleteRisk(id);
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
