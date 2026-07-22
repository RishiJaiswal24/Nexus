import { NextRequest, NextResponse } from "next/server";
import { updateResource, deleteResource, UpdateResourceInput } from "@/lib/server/schedule-store";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/schedule/resources/[id]">) {
  const { id } = await ctx.params;
  let body: UpdateResourceInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const record = await updateResource(id, body);
  if (!record) return NextResponse.json({ error: "Resource not found" }, { status: 404 });
  return NextResponse.json({ record });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/schedule/resources/[id]">) {
  const { id } = await ctx.params;
  const deleted = await deleteResource(id);
  if (!deleted) return NextResponse.json({ error: "Resource not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
