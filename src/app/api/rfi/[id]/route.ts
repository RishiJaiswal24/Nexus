import { NextRequest, NextResponse } from "next/server";
import { getRfi, updateRfi, deleteRfi, UpdateRfiInput } from "@/lib/server/rfi-store";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/rfi/[id]">) {
  const { id } = await ctx.params;
  const record = await getRfi(id);
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/rfi/[id]">) {
  const { id } = await ctx.params;
  let patch: UpdateRfiInput;
  try {
    patch = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const record = await updateRfi(id, patch);
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/rfi/[id]">) {
  const { id } = await ctx.params;
  const ok = await deleteRfi(id);
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
